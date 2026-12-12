import { describe, expect, it } from 'vitest';
import { initSock, searchSpot } from '../src/sim/obstacles/sock';
import { createRng } from '../src/sim/rng';

describe('sock', () => {
  it('gömmer strumpan på ett giltigt ställe och varierar mellan frön', () => {
    const places = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) {
      const s = initSock(createRng(seed), 6);
      expect(s.hiddenAt).toBeGreaterThanOrEqual(0);
      expect(s.hiddenAt).toBeLessThan(6);
      expect(s.searched).toEqual([false, false, false, false, false, false]);
      expect(s.found).toBe(false);
      places.add(s.hiddenAt);
    }
    expect(places.size).toBe(6);
  });

  it('fel ställe är tomt och går inte att söka igen', () => {
    const s = initSock(createRng(1), 6);
    const wrong = (s.hiddenAt + 1) % 6;
    expect(searchSpot(s, wrong)).toBe('empty');
    expect(s.found).toBe(false);
    expect(searchSpot(s, wrong)).toBe('already');
  });

  it('rätt ställe hittar strumpan', () => {
    const s = initSock(createRng(1), 6);
    expect(searchSpot(s, s.hiddenAt)).toBe('found');
    expect(s.found).toBe(true);
  });

  it('efter att strumpan är hittad finns inget mer att leta efter', () => {
    const s = initSock(createRng(1), 6);
    searchSpot(s, s.hiddenAt);
    expect(searchSpot(s, (s.hiddenAt + 1) % 6)).toBe('already');
  });
});
