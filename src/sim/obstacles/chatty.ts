import { CONFIG } from '../../config';
import { clamp, dist } from '../geometry';
import { CHATTY_HOME, NPC_AREA } from '../layout';
import type { Rng } from '../rng';
import { scheduleTimes } from '../schedule';
import type { Vec2 } from '../types';

export type ChattyPhase = 'idle' | 'chasing' | 'talking' | 'returning';

export interface ChattyState {
  /** Tidpunkter (sekunder in i rundan) då lagkamraten får lust att prata. */
  schedule: number[];
  nextVisit: number;
  phase: ChattyPhase;
  phaseLeft: number;
  pos: Vec2;
  home: Vec2;
  facing: number;
  moving: boolean;
  line: string;
}

export type ChattyEvent = { type: 'caught'; line: string } | null;

export const CHATTY_LINES: readonly string[] = [
  'Såg du mitt mål?!',
  'Vilken räddning du gjorde!',
  'Ska du med och spela i morgon?',
  'Kolla min nya klubba!',
];

export function initChatty(rng: Rng): ChattyState {
  const c = CONFIG.chatty;
  return {
    schedule: scheduleTimes(rng, c.visits, c.earliest, c.latest, c.minGap),
    nextVisit: 0,
    phase: 'idle',
    phaseLeft: 0,
    pos: { ...CHATTY_HOME },
    home: { ...CHATTY_HOME },
    facing: Math.PI,
    moving: false,
    line: '',
  };
}

function stepToward(s: ChattyState, target: Vec2, step: number): void {
  const dx = target.x - s.pos.x;
  const dz = target.z - s.pos.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return;
  const k = Math.min(1, step / distance);
  s.pos.x = clamp(s.pos.x + dx * k, NPC_AREA.minX, NPC_AREA.maxX);
  s.pos.z = clamp(s.pos.z + dz * k, NPC_AREA.minZ, NPC_AREA.maxZ);
  s.facing = Math.atan2(dx, dz);
  s.moving = true;
}

export function updateChatty(
  s: ChattyState,
  dt: number,
  elapsed: number,
  playerPos: Vec2,
  playerInBooth: boolean,
  rng: Rng,
): ChattyEvent {
  const c = CONFIG.chatty;
  const step = CONFIG.player.speed * c.speedFactor * dt;
  s.moving = false;
  switch (s.phase) {
    case 'idle':
      if (s.nextVisit < s.schedule.length && elapsed >= s.schedule[s.nextVisit]) {
        s.nextVisit++;
        s.phase = 'chasing';
        s.phaseLeft = c.giveUpAfter;
      }
      return null;
    case 'chasing':
      stepToward(s, playerPos, step);
      if (!playerInBooth && dist(s.pos, playerPos) <= c.catchRange) {
        s.phase = 'talking';
        s.phaseLeft = c.stun;
        s.line = rng.pick(CHATTY_LINES);
        return { type: 'caught', line: s.line };
      }
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'returning';
      return null;
    case 'talking':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'returning';
      return null;
    case 'returning':
      stepToward(s, s.home, step);
      if (dist(s.pos, s.home) < 0.05) {
        s.pos = { ...s.home };
        s.facing = Math.PI;
        s.phase = 'idle';
      }
      return null;
  }
}
