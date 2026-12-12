import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { DOOR, PARENT_POS, ROOM, SPOT } from '../src/sim/layout';
import {
  initParent,
  PARENT_LINES,
  parentBlocksDoor,
  parentSees,
  updateParent,
  type ParentEvent,
  type ParentState,
} from '../src/sim/obstacles/parent';
import { createRng } from '../src/sim/rng';
import type { Vec2 } from '../src/sim/types';

const DT = 0.1;
const HIDDEN: Vec2 = { x: 5, z: 3 };
const VISIBLE: Vec2 = { x: 0, z: 0 };

function parentWith(schedule: number[]): ParentState {
  return { schedule, nextVisit: 0, phase: 'away', phaseLeft: 0, line: '' };
}

/** Kör föräldern från `from` till `to` sekunder och samlar händelserna. */
function run(s: ParentState, from: number, to: number, playerPos: Vec2): ParentEvent[] {
  const rng = createRng(1);
  const events: ParentEvent[] = [];
  for (let t = from; t < to; t += DT) {
    const event = updateParent(s, DT, t, playerPos, rng);
    if (event) events.push(event);
  }
  return events;
}

describe('parentSees', () => {
  it('ser mitt i rummet och spelarens plats', () => {
    expect(parentSees(VISIBLE)).toBe(true);
    expect(parentSees(SPOT)).toBe(true);
  });

  it('ser alltid den som står precis vid dörren', () => {
    expect(parentSees(DOOR)).toBe(true);
    expect(parentSees({ x: -6.5, z: 1 })).toBe(true);
  });

  it('ser inte hörnet bredvid dörren', () => {
    expect(parentSees({ x: -6, z: -4 })).toBe(false);
    expect(parentSees({ x: -6, z: 4 })).toBe(false);
  });

  it('synfältet håller sig innanför rummets väggar', () => {
    const c = CONFIG.parent;
    const reach = c.coneRange * Math.sin((c.coneHalfAngleDeg * Math.PI) / 180);
    expect(PARENT_POS.z + reach).toBeLessThanOrEqual(ROOM.maxZ);
    expect(PARENT_POS.z - reach).toBeGreaterThanOrEqual(ROOM.minZ);
  });

  it('ser 32° åt sidan men inte 34°', () => {
    const at = (degrees: number, distance: number): Vec2 => ({
      x: PARENT_POS.x + distance * Math.cos((degrees * Math.PI) / 180),
      z: PARENT_POS.z + distance * Math.sin((degrees * Math.PI) / 180),
    });
    expect(parentSees(at(32, 5))).toBe(true);
    expect(parentSees(at(-32, 5))).toBe(true);
    expect(parentSees(at(34, 5))).toBe(false);
    expect(parentSees(at(-34, 5))).toBe(false);
  });

  it('ser åt alla håll inom closeRange men inte strax utanför', () => {
    const near = CONFIG.parent.closeRange - 0.05;
    const far = CONFIG.parent.closeRange + 0.05;
    expect(CONFIG.parent.closeRange).toBe(1.2);
    expect(parentSees({ x: PARENT_POS.x, z: near })).toBe(true);
    expect(parentSees({ x: PARENT_POS.x, z: -near })).toBe(true);
    expect(parentSees({ x: PARENT_POS.x, z: far })).toBe(false);
    expect(parentSees({ x: PARENT_POS.x, z: -far })).toBe(false);
  });

  it('ser inte in i duschdelen eller längre än räckvidden', () => {
    expect(parentSees({ x: 5, z: 0 })).toBe(false);
    expect(parentSees({ x: 3.5, z: 0 })).toBe(false);
  });
});

describe('parent', () => {
  it('planerar besök enligt konfigurationen', () => {
    const c = CONFIG.parent;
    for (let seed = 1; seed <= 50; seed++) {
      const s = initParent(createRng(seed));
      expect(s.schedule).toHaveLength(c.visits);
      expect(s.schedule[0]).toBeGreaterThanOrEqual(c.earliest);
      expect(s.schedule[1]).toBeLessThanOrEqual(c.latest);
      expect(s.schedule[1] - s.schedule[0]).toBeGreaterThanOrEqual(c.minGap);
      expect(s.phase).toBe('away');
    }
  });

  it('knackar först, tittar sedan och går om ingen syns', () => {
    const s = parentWith([10]);
    expect(run(s, 0, 9.9, HIDDEN)).toEqual([]);
    expect(s.phase).toBe('away');

    expect(run(s, 10, 10.1, HIDDEN)).toEqual([{ type: 'knock' }]);
    expect(s.phase).toBe('warning');
    expect(parentBlocksDoor(s)).toBe(false);

    run(s, 10.1, 10.1 + CONFIG.parent.warning + 0.2, HIDDEN);
    expect(s.phase).toBe('watching');
    expect(parentBlocksDoor(s)).toBe(true);

    const events = run(s, 13, 13 + CONFIG.parent.stay + 0.5, HIDDEN);
    expect(events).toEqual([]);
    expect(s.phase).toBe('away');
  });

  it('fångar ingen under knackvarningen, hur synlig spelaren än är', () => {
    const s = parentWith([1]);
    const events = run(s, 0, 1 + CONFIG.parent.warning - 0.3, VISIBLE);
    expect(events).toEqual([{ type: 'knock' }]);
    expect(s.phase).toBe('warning');
    expect(parentBlocksDoor(s)).toBe(false);
  });

  it('fångar en spelare som syns och går sedan', () => {
    const s = parentWith([1]);
    const events = run(s, 0, 4, VISIBLE);
    expect(events[0]).toEqual({ type: 'knock' });
    expect(events[1]?.type).toBe('caught');
    const caught = events[1] as { type: 'caught'; line: string };
    expect(PARENT_LINES).toContain(caught.line);
    expect(events).toHaveLength(2);
    expect(s.phase).toBe('talking');
    expect(parentBlocksDoor(s)).toBe(true);

    run(s, 4, 4 + CONFIG.parent.stun + 0.5, VISIBLE);
    expect(s.phase).toBe('away');
    expect(parentBlocksDoor(s)).toBe(false);
  });

  it('kommer tillbaka för nästa besök', () => {
    const s = parentWith([1, 30]);
    run(s, 0, 20, HIDDEN);
    expect(s.phase).toBe('away');
    const events = run(s, 20, 31, HIDDEN);
    expect(events).toEqual([{ type: 'knock' }]);
    expect(s.nextVisit).toBe(2);
  });
});
