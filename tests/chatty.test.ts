import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dist, pointInRect } from '../src/sim/geometry';
import { CHATTY_HOME, NPC_AREA } from '../src/sim/layout';
import {
  CHATTY_LINES,
  initChatty,
  updateChatty,
  type ChattyEvent,
  type ChattyState,
} from '../src/sim/obstacles/chatty';
import { createRng } from '../src/sim/rng';
import type { Vec2 } from '../src/sim/types';

const DT = 0.1;

function chattyWith(schedule: number[]): ChattyState {
  return { ...initChatty(createRng(1)), schedule };
}

function run(
  s: ChattyState,
  from: number,
  to: number,
  playerPos: Vec2,
  playerInBooth = false,
): ChattyEvent[] {
  const rng = createRng(1);
  const events: ChattyEvent[] = [];
  for (let t = from; t < to; t += DT) {
    const event = updateChatty(s, DT, t, playerPos, playerInBooth, rng);
    if (event) events.push(event);
    expect(pointInRect(s.pos, NPC_AREA)).toBe(true);
  }
  return events;
}

describe('chatty', () => {
  it('planerar två pratstunder och börjar hemma', () => {
    const c = CONFIG.chatty;
    const s = initChatty(createRng(3));
    expect(s.schedule).toHaveLength(c.visits);
    expect(s.schedule[0]).toBeGreaterThanOrEqual(c.earliest);
    expect(s.schedule[1] - s.schedule[0]).toBeGreaterThanOrEqual(c.minGap);
    expect(s.pos).toEqual(CHATTY_HOME);
    expect(s.phase).toBe('idle');
  });

  it('står still tills det är dags', () => {
    const s = chattyWith([5]);
    run(s, 0, 4.9, { x: 0, z: 0 });
    expect(s.pos).toEqual(CHATTY_HOME);
    expect(s.phase).toBe('idle');
  });

  it('går mot spelaren i 70 % av spelarens fart', () => {
    const s = chattyWith([0]);
    const player = { x: 3, z: -3 };
    const before = dist(s.pos, player);
    run(s, 0, 1.1, player);
    const speed = CONFIG.player.speed * CONFIG.chatty.speedFactor;
    expect(before - dist(s.pos, player)).toBeCloseTo(speed * 1, 0);
    expect(s.moving).toBe(true);
  });

  it('fångar en spelare som står still och går sedan hem', () => {
    const s = chattyWith([0]);
    const player = { x: -3, z: 1 };
    const events = run(s, 0, 3, player);
    expect(events).toHaveLength(1);
    const caught = events[0] as { type: 'caught'; line: string };
    expect(caught.type).toBe('caught');
    expect(CHATTY_LINES).toContain(caught.line);
    expect(s.phase).toBe('talking');

    run(s, 3, 3 + CONFIG.chatty.stun + 3, player);
    expect(s.phase).toBe('idle');
    expect(s.pos).toEqual(CHATTY_HOME);
  });

  it('ger upp om spelaren håller sig i duschdelen', () => {
    const s = chattyWith([0]);
    const events = run(s, 0, CONFIG.chatty.giveUpAfter + 6, { x: 5, z: 2 });
    expect(events).toEqual([]);
    expect(s.phase).toBe('idle');
  });

  it('fångar inte en spelare som står i duschen', () => {
    const s = chattyWith([0]);
    const events = run(s, 0, 5, { x: -3, z: 3 }, true);
    expect(events).toEqual([]);
  });
});
