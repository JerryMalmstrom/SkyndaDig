import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dist, pointInRect } from '../src/sim/geometry';
import { PUDDLE_ZONES } from '../src/sim/layout';
import { initPuddles, onPuddle } from '../src/sim/obstacles/puddles';
import { createRng } from '../src/sim/rng';

describe('puddles', () => {
  it('lägger ut tre till fem pölar i zonerna, med avstånd emellan', () => {
    const c = CONFIG.puddles;
    for (let seed = 1; seed <= 100; seed++) {
      const { puddles } = initPuddles(createRng(seed));
      expect(puddles.length).toBeGreaterThanOrEqual(c.min);
      expect(puddles.length).toBeLessThanOrEqual(c.max);
      for (const puddle of puddles) {
        expect(PUDDLE_ZONES.some((zone) => pointInRect(puddle, zone))).toBe(true);
      }
      for (let i = 0; i < puddles.length; i++) {
        for (let j = i + 1; j < puddles.length; j++) {
          expect(dist(puddles[i], puddles[j])).toBeGreaterThanOrEqual(c.minSpacing);
        }
      }
    }
  });

  it('samma frö ger samma pölar', () => {
    expect(initPuddles(createRng(9))).toEqual(initPuddles(createRng(9)));
  });

  it('onPuddle känner av om man står i en pöl', () => {
    const s = { puddles: [{ x: 2, z: 0 }] };
    expect(onPuddle(s, { x: 2.3, z: 0.2 })).toBe(true);
    expect(onPuddle(s, { x: 2.7, z: 0 })).toBe(false);
  });
});
