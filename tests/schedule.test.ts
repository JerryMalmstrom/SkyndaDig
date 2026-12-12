import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';
import { scheduleTimes } from '../src/sim/schedule';

describe('scheduleTimes', () => {
  it('ger sorterade tider inom fönstret med minsta avstånd', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const times = scheduleTimes(createRng(seed), 3, 10, 80, 20);
      expect(times).toHaveLength(3);
      expect(times[0]).toBeGreaterThanOrEqual(10);
      expect(times[2]).toBeLessThanOrEqual(80);
      expect(times[1] - times[0]).toBeGreaterThanOrEqual(20);
      expect(times[2] - times[1]).toBeGreaterThanOrEqual(20);
    }
  });

  it('ger olika tider för olika frön', () => {
    const a = scheduleTimes(createRng(1), 2, 10, 70, 25);
    const b = scheduleTimes(createRng(2), 2, 10, 70, 25);
    expect(a).not.toEqual(b);
  });

  it('kastar fel om fönstret är för litet', () => {
    expect(() => scheduleTimes(createRng(1), 3, 0, 10, 20)).toThrow();
  });
});
