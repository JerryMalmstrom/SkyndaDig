import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { BENCH_NORTH, ROOM } from '../src/sim/layout';
import { createPlayer, movePlayer, stunPlayer, tickStun } from '../src/sim/player';
import type { InputState } from '../src/sim/types';

const DT = 1 / 60;
const input = (moveX: number, moveZ: number): InputState => ({ moveX, moveZ, action: false });

function run(player: ReturnType<typeof createPlayer>, inp: InputState, seconds: number): void {
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) movePlayer(player, inp, DT);
}

describe('player', () => {
  it('springer i full fart åt höger', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(1, 0), 0.5);
    expect(p.pos.x - startX).toBeCloseTo(CONFIG.player.speed * 0.5, 1);
    expect(p.moving).toBe(true);
    expect(p.running).toBe(true);
    expect(p.facing).toBeCloseTo(Math.PI / 2);
  });

  it('går försiktigt i halv fart när styrkan är låg', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(0.5, 0), 0.5);
    expect(p.pos.x - startX).toBeCloseTo(CONFIG.player.speed * CONFIG.player.walkFactor * 0.5, 1);
    expect(p.moving).toBe(true);
    expect(p.running).toBe(false);
  });

  it('går inte fortare diagonalt', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    run(p, input(1, 1), 0.5);
    const moved = Math.hypot(p.pos.x - start.x, p.pos.z - start.z);
    expect(moved).toBeCloseTo(CONFIG.player.speed * 0.5, 1);
  });

  it('står still utan inmatning', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    run(p, input(0, 0), 0.5);
    expect(p.pos).toEqual(start);
    expect(p.moving).toBe(false);
  });

  it('stannar mot bänken', () => {
    const p = createPlayer();
    run(p, input(0, -1), 2);
    expect(p.pos.z).toBeGreaterThanOrEqual(BENCH_NORTH.maxZ + CONFIG.player.radius - 0.001);
  });

  it('glider längs bänken när man går snett mot den', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(1, -1), 1);
    expect(p.pos.x).toBeGreaterThan(startX + 1);
  });

  it('stannar vid rummets väggar', () => {
    const p = createPlayer();
    p.pos = { x: 0, z: 0 };
    run(p, input(-1, 0), 5);
    expect(p.pos.x).toBeCloseTo(ROOM.minX + CONFIG.player.radius);
  });

  it('kan inte röra sig när hen har fastnat eller står i duschen', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    stunPlayer(p, 'talk', 3);
    run(p, input(1, 0), 0.5);
    expect(p.pos).toEqual(start);

    const q = createPlayer();
    q.inBooth = 1;
    run(q, input(1, 0), 0.5);
    expect(q.pos).toEqual(start);
  });

  it('stun räknar ner och nollställs', () => {
    const p = createPlayer();
    stunPlayer(p, 'slip', 1.5);
    expect(p.stunKind).toBe('slip');
    tickStun(p, 1);
    expect(p.stunLeft).toBeCloseTo(0.5);
    tickStun(p, 1);
    expect(p.stunLeft).toBe(0);
    expect(p.stunKind).toBe('none');
  });

  it('en kortare stun ersätter inte en längre', () => {
    const p = createPlayer();
    stunPlayer(p, 'talk', 3);
    stunPlayer(p, 'slip', 1.5);
    expect(p.stunLeft).toBe(3);
    expect(p.stunKind).toBe('talk');
  });
});
