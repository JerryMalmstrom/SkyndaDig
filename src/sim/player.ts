import { CONFIG } from '../config';
import { circleHitsRect, clamp } from './geometry';
import { COLLIDERS, PLAYER_START, ROOM } from './layout';
import type { InputState, Vec2 } from './types';

export type StunKind = 'none' | 'slip' | 'talk';

export interface PlayerState {
  pos: Vec2;
  /** Riktning i radianer: 0 pekar mot kameran (+z), π/2 åt höger (+x). */
  facing: number;
  moving: boolean;
  /** Sant när spelaren rör sig i full fart (då kan man halka). */
  running: boolean;
  stunLeft: number;
  stunKind: StunKind;
  /** Index för duschbåset spelaren står i, annars null. */
  inBooth: number | null;
}

export function createPlayer(): PlayerState {
  return {
    pos: { ...PLAYER_START },
    facing: 0,
    moving: false,
    running: false,
    stunLeft: 0,
    stunKind: 'none',
    inBooth: null,
  };
}

export function canMove(p: PlayerState): boolean {
  return p.stunLeft <= 0 && p.inBooth === null;
}

function blocked(pos: Vec2): boolean {
  return COLLIDERS.some((rect) => circleHitsRect(pos, CONFIG.player.radius, rect));
}

export function movePlayer(p: PlayerState, input: InputState, dt: number): void {
  p.moving = false;
  p.running = false;
  if (!canMove(p)) return;

  const strength = Math.min(1, Math.hypot(input.moveX, input.moveZ));
  if (strength < 0.05) return;
  const length = Math.hypot(input.moveX, input.moveZ);
  const dirX = input.moveX / length;
  const dirZ = input.moveZ / length;

  const careful = strength < CONFIG.player.walkThreshold;
  const speed = CONFIG.player.speed * (careful ? CONFIG.player.walkFactor : 1);
  const r = CONFIG.player.radius;

  // Flytta en axel i taget så att spelaren glider längs väggar i stället för att fastna.
  const nextX = clamp(p.pos.x + dirX * speed * dt, ROOM.minX + r, ROOM.maxX - r);
  if (!blocked({ x: nextX, z: p.pos.z })) p.pos.x = nextX;
  const nextZ = clamp(p.pos.z + dirZ * speed * dt, ROOM.minZ + r, ROOM.maxZ - r);
  if (!blocked({ x: p.pos.x, z: nextZ })) p.pos.z = nextZ;

  p.facing = Math.atan2(dirX, dirZ);
  p.moving = true;
  p.running = !careful;
}

/** Gör att spelaren fastnar. En pågående längre väntan förkortas aldrig. */
export function stunPlayer(p: PlayerState, kind: Exclude<StunKind, 'none'>, seconds: number): void {
  if (seconds > p.stunLeft) {
    p.stunLeft = seconds;
    p.stunKind = kind;
  }
}

export function tickStun(p: PlayerState, dt: number): void {
  if (p.stunLeft <= 0) return;
  p.stunLeft = Math.max(0, p.stunLeft - dt);
  if (p.stunLeft === 0) p.stunKind = 'none';
}
