import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';

describe('createRng', () => {
  it('ger samma följd för samma frö', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('ger olika följd för olika frön', () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 5 }, () => a.next())).not.toEqual(
      Array.from({ length: 5 }, () => b.next()),
    );
  });

  it('next ligger i [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('int ger heltal med båda gränserna inräknade', () => {
    const rng = createRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(rng.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('range håller sig inom gränserna', () => {
    const rng = createRng(9);
    for (let i = 0; i < 1000; i++) {
      const value = rng.range(5, 20);
      expect(value).toBeGreaterThanOrEqual(5);
      expect(value).toBeLessThan(20);
    }
  });

  it('chance följer sannolikheten ungefär', () => {
    const rng = createRng(11);
    let hits = 0;
    for (let i = 0; i < 10000; i++) if (rng.chance(0.4)) hits++;
    expect(hits).toBeGreaterThan(3700);
    expect(hits).toBeLessThan(4300);
  });

  it('pick väljer ett element ur listan', () => {
    const rng = createRng(5);
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 50; i++) expect(items).toContain(rng.pick(items));
  });

  it('shuffle behåller alla element och ändrar inte originalet', () => {
    const rng = createRng(8);
    const items = [1, 2, 3, 4, 5, 6];
    const shuffled = rng.shuffle(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...shuffled].sort()).toEqual(items);
  });
});
