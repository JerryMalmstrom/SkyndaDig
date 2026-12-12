import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  drawTakeIn,
  enterBooth,
  initShowers,
  isBoothFree,
  leaveBooth,
  tickColdWater,
  updateShowers,
  type Booth,
  type Occupant,
  type ShowersState,
} from '../src/sim/obstacles/showers';
import { createRng } from '../src/sim/rng';

const DT = 0.1;

function freeBooth(seed: number): Booth {
  const rng = createRng(seed);
  return { occupant: 'none', busyLeft: 0, freeFor: 0, takeIn: drawTakeIn(rng), rng };
}

function allFree(seed = 1): ShowersState {
  return {
    booths: [0, 1, 2].map((i) => freeBooth(seed * 10 + i)),
    coldPlanned: false,
    coldAt: 0.5,
    coldLeft: 0,
    coldDone: false,
  };
}

/** Låter en lagkamrat stå i båset i `seconds` sekunder. */
function occupy(s: ShowersState, index: number, seconds: number): void {
  s.booths[index].occupant = 'npc';
  s.booths[index].busyLeft = seconds;
}

interface Takeover {
  t: number;
  occupant: Occupant;
}

/** Stegar duscharna med `dt` och antecknar per bås när det byter läge. */
function takeovers(seed: number, dt: number, seconds: number): Takeover[][] {
  const s = initShowers(createRng(seed));
  const log: Takeover[][] = s.booths.map(() => []);
  const steps = Math.round(seconds / dt);
  for (let i = 1; i <= steps; i++) {
    const before = s.booths.map((b) => b.occupant);
    updateShowers(s, dt);
    s.booths.forEach((b, j) => {
      if (b.occupant !== before[j]) log[j].push({ t: i * dt, occupant: b.occupant });
    });
  }
  return log;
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
      for (const booth of s.booths.filter((b) => b.occupant === 'none')) {
        expect(booth.freeFor).toBe(0);
        expect(booth.takeIn).toBeGreaterThanOrEqual(c.freeGrace);
      }
    }
  });

  it('planerar kallvattnet inom fönstret i konfigurationen', () => {
    const c = CONFIG.showers;
    expect([c.coldAtMin, c.coldAtMax]).toEqual([0.3, 0.7]);
    let planned = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = initShowers(createRng(seed));
      expect(s.coldAt).toBeGreaterThanOrEqual(c.coldAtMin);
      expect(s.coldAt).toBeLessThan(c.coldAtMax);
      if (s.coldPlanned) planned++;
    }
    expect(planned / 200).toBeGreaterThan(c.coldChance - 0.12);
    expect(planned / 200).toBeLessThan(c.coldChance + 0.12);
  });

  it('ett bås blir ledigt när lagkamraten är klar', () => {
    const s = allFree();
    occupy(s, 0, 1);
    for (let i = 0; i < 9; i++) updateShowers(s, DT);
    expect(isBoothFree(s, 0)).toBe(false);
    for (let i = 0; i < 2; i++) updateShowers(s, DT);
    expect(isBoothFree(s, 0)).toBe(true);
    expect(s.booths[0].takeIn).toBeGreaterThanOrEqual(CONFIG.showers.freeGrace);
  });

  it('ett ledigt bås står ledigt minst freeGrace sekunder', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const s = allFree(seed);
      const steps = Math.floor((CONFIG.showers.freeGrace - 0.2) / DT);
      for (let i = 0; i < steps; i++) updateShowers(s, DT);
      expect(s.booths.every((b) => b.occupant === 'none')).toBe(true);
    }
  });

  it('lediga bås tas så småningom av lagkamrater', () => {
    const s = allFree(4);
    let everTaken = false;
    for (let i = 0; i < 1200; i++) {
      updateShowers(s, DT);
      if (s.booths.some((b) => b.occupant === 'npc')) everTaken = true;
    }
    expect(everTaken).toBe(true);
  });

  it('väntan på en lagkamrat är minst freeGrace och i snitt freeGrace + 1/npcTakeRate', () => {
    const c = CONFIG.showers;
    const rng = createRng(7);
    const draws = Array.from({ length: 20000 }, () => drawTakeIn(rng));
    expect(draws.every((t) => Number.isFinite(t) && t >= c.freeGrace)).toBe(true);
    const mean = draws.reduce((sum, t) => sum + t, 0) / draws.length;
    expect(mean).toBeGreaterThan(c.freeGrace + 1 / c.npcTakeRate - 0.3);
    expect(mean).toBeLessThan(c.freeGrace + 1 / c.npcTakeRate + 0.3);
  });

  it('en lagkamrat tar båset när takeIn sekunder har gått och duschar 8–15 sekunder', () => {
    const c = CONFIG.showers;
    const s = allFree();
    for (const booth of s.booths) booth.takeIn = Infinity;
    s.booths[1].takeIn = 5;
    for (let i = 0; i < 48; i++) updateShowers(s, DT);
    expect(isBoothFree(s, 1)).toBe(true);
    for (let i = 0; i < 4; i++) updateShowers(s, DT);
    expect(s.booths[1].occupant).toBe('npc');
    expect(s.booths[1].busyLeft).toBeGreaterThan(c.npcTimeMin - 0.3);
    expect(s.booths[1].busyLeft).toBeLessThanOrEqual(c.npcTimeMax);
    expect(isBoothFree(s, 0)).toBe(true);
    expect(isBoothFree(s, 2)).toBe(true);
  });

  it('varje bås har egen slump: det som händer i ett bås påverkar inte de andra', () => {
    const alone = initShowers(createRng(11));
    const disturbed = initShowers(createRng(11));
    for (const s of [alone, disturbed]) {
      for (const booth of s.booths) {
        booth.occupant = 'none';
        booth.busyLeft = 0;
        booth.freeFor = 0;
        booth.takeIn = drawTakeIn(booth.rng);
      }
    }
    // Spelaren går in och ut ur bås 0 flera gånger i den ena omgången.
    for (let i = 0; i < 600; i++) {
      if (i % 20 === 0 && i < 100) {
        enterBooth(disturbed, 0);
        leaveBooth(disturbed, 0);
      }
      updateShowers(alone, DT);
      updateShowers(disturbed, DT);
      expect(disturbed.booths[1].occupant).toBe(alone.booths[1].occupant);
      expect(disturbed.booths[2].occupant).toBe(alone.booths[2].occupant);
      expect(disturbed.booths[2].busyLeft).toBe(alone.booths[2].busyLeft);
    }
  });

  it('samma frö ger samma bås-övertaganden oavsett steglängd', () => {
    const SECONDS = 120;
    const steps = [1 / 30, 1 / 60, 1 / 120];
    let total = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const [coarse, ...finer] = steps.map((dt) => takeovers(seed, dt, SECONDS));
      for (const log of finer) {
        coarse.forEach((expected, booth) => {
          expect(log[booth].map((e) => e.occupant)).toEqual(expected.map((e) => e.occupant));
          expected.forEach((e, k) => {
            // Samma tidpunkt, så när som på ett steg.
            expect(Math.abs(log[booth][k].t - e.t)).toBeLessThanOrEqual(steps[0] + 1e-6);
          });
        });
      }
      total += coarse.reduce((sum, log) => sum + log.length, 0);
    }
    // Testet ska faktiskt ha sett en hel del övertaganden.
    expect(total).toBeGreaterThan(200);
  });

  it('leaveBooth drar en ny väntan ur båsets egen slump', () => {
    const s = allFree();
    s.booths[2].takeIn = Infinity;
    enterBooth(s, 2);
    leaveBooth(s, 2);
    expect(s.booths[2].freeFor).toBe(0);
    expect(Number.isFinite(s.booths[2].takeIn)).toBe(true);
    expect(s.booths[2].takeIn).toBeGreaterThanOrEqual(CONFIG.showers.freeGrace);
  });

  it('spelaren kan bara gå in i ett ledigt bås', () => {
    const s = allFree();
    occupy(s, 1, 10);
    expect(enterBooth(s, 1)).toBe(false);
    expect(enterBooth(s, 0)).toBe(true);
    expect(s.booths[0].occupant).toBe('player');
    expect(isBoothFree(s, 0)).toBe(false);
  });

  it('ingen lagkamrat tar spelarens bås', () => {
    const s = allFree();
    enterBooth(s, 0);
    for (let i = 0; i < 1200; i++) updateShowers(s, DT);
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
    occupy(s, 1, 10);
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

  it('kallvattenpausen följer inte med ut ur båset', () => {
    const s = allFree();
    s.coldPlanned = true;
    s.coldAt = 0.5;
    enterBooth(s, 0);
    expect(tickColdWater(s, 0.5, DT)).toEqual({ paused: true, started: true });
    expect(s.coldLeft).toBeGreaterThan(0);

    leaveBooth(s, 0);
    expect(s.coldLeft).toBe(0);
    expect(s.coldDone).toBe(true);

    // Nästa dusch börjar utan paus, och vattnet blir inte kallt en gång till.
    enterBooth(s, 0);
    expect(tickColdWater(s, 0, DT)).toEqual({ paused: false, started: false });
    expect(tickColdWater(s, 0.6, DT)).toEqual({ paused: false, started: false });
  });

  it('utan planerat kallvatten pausas duschen aldrig', () => {
    const s = allFree();
    for (let progress = 0; progress <= 1; progress += 0.05) {
      expect(tickColdWater(s, progress, DT).paused).toBe(false);
    }
  });
});
