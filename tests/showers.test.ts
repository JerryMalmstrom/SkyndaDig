import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  enterBooth,
  initShowers,
  isBoothFree,
  leaveBooth,
  tickColdWater,
  updateShowers,
  type ShowersState,
} from '../src/sim/obstacles/showers';
import { createRng } from '../src/sim/rng';

const DT = 0.1;

function allFree(): ShowersState {
  return {
    booths: Array.from({ length: 3 }, () => ({ occupant: 'none' as const, busyLeft: 0, freeFor: 0 })),
    coldPlanned: false,
    coldAt: 0.5,
    coldLeft: 0,
    coldDone: false,
  };
}

describe('showers', () => {
  it('börjar med två eller tre upptagna bås', () => {
    const c = CONFIG.showers;
    for (let seed = 1; seed <= 100; seed++) {
      const s = initShowers(createRng(seed));
      expect(s.booths).toHaveLength(c.count);
      const busy = s.booths.filter((b) => b.occupant === 'npc');
      expect(busy.length).toBeGreaterThanOrEqual(c.initialBusyMin);
      expect(busy.length).toBeLessThanOrEqual(c.initialBusyMax);
      for (const booth of busy) {
        expect(booth.busyLeft).toBeGreaterThanOrEqual(c.initialTimeMin);
        expect(booth.busyLeft).toBeLessThanOrEqual(c.initialTimeMax);
      }
    }
  });

  it('ett bås blir ledigt när lagkamraten är klar', () => {
    const s = allFree();
    s.booths[0] = { occupant: 'npc', busyLeft: 1, freeFor: 0 };
    const rng = createRng(1);
    for (let i = 0; i < 9; i++) updateShowers(s, DT, rng);
    expect(isBoothFree(s, 0)).toBe(false);
    for (let i = 0; i < 2; i++) updateShowers(s, DT, rng);
    expect(isBoothFree(s, 0)).toBe(true);
  });

  it('ett ledigt bås står ledigt minst freeGrace sekunder', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const s = allFree();
      const rng = createRng(seed);
      const steps = Math.floor((CONFIG.showers.freeGrace - 0.2) / DT);
      for (let i = 0; i < steps; i++) updateShowers(s, DT, rng);
      expect(s.booths.every((b) => b.occupant === 'none')).toBe(true);
    }
  });

  it('lediga bås tas så småningom av lagkamrater', () => {
    const s = allFree();
    const rng = createRng(4);
    let everTaken = false;
    for (let i = 0; i < 1200; i++) {
      updateShowers(s, DT, rng);
      if (s.booths.some((b) => b.occupant === 'npc')) everTaken = true;
    }
    expect(everTaken).toBe(true);
  });

  it('spelaren kan bara gå in i ett ledigt bås', () => {
    const s = allFree();
    s.booths[1] = { occupant: 'npc', busyLeft: 10, freeFor: 0 };
    expect(enterBooth(s, 1)).toBe(false);
    expect(enterBooth(s, 0)).toBe(true);
    expect(s.booths[0].occupant).toBe('player');
    expect(isBoothFree(s, 0)).toBe(false);
  });

  it('ingen lagkamrat tar spelarens bås', () => {
    const s = allFree();
    enterBooth(s, 0);
    const rng = createRng(2);
    for (let i = 0; i < 1200; i++) updateShowers(s, DT, rng);
    expect(s.booths[0].occupant).toBe('player');
  });

  it('båset blir ledigt när spelaren går ut', () => {
    const s = allFree();
    enterBooth(s, 2);
    leaveBooth(s, 2);
    expect(isBoothFree(s, 2)).toBe(true);
  });

  it('leaveBooth rör inte en lagkamrats bås', () => {
    const s = allFree();
    s.booths[1] = { occupant: 'npc', busyLeft: 10, freeFor: 0 };
    leaveBooth(s, 1);
    expect(s.booths[1].occupant).toBe('npc');
  });

  it('kallt vatten pausar duschen en gång i ungefär coldPause sekunder', () => {
    const s = allFree();
    s.coldPlanned = true;
    s.coldAt = 0.5;

    expect(tickColdWater(s, 0.4, DT)).toEqual({ paused: false, started: false });
    expect(tickColdWater(s, 0.5, DT)).toEqual({ paused: true, started: true });

    let pausedTicks = 1;
    for (let i = 0; i < 100; i++) {
      if (tickColdWater(s, 0.5, DT).paused) pausedTicks++;
    }
    const expected = CONFIG.showers.coldPause / DT;
    expect(pausedTicks).toBeGreaterThanOrEqual(expected);
    expect(pausedTicks).toBeLessThanOrEqual(expected + 2);
    expect(tickColdWater(s, 0.9, DT)).toEqual({ paused: false, started: false });
  });

  it('utan planerat kallvatten pausas duschen aldrig', () => {
    const s = allFree();
    for (let progress = 0; progress <= 1; progress += 0.05) {
      expect(tickColdWater(s, progress, DT).paused).toBe(false);
    }
  });
});
