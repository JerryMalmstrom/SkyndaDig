import { describe, expect, it } from 'vitest';
import { loadBest, saveBest, type KeyValueStore } from '../src/ui/storage';

function fakeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('nekad');
  },
  setItem: () => {
    throw new Error('nekad');
  },
};

describe('storage', () => {
  it('har inget rekord från början', () => {
    expect(loadBest(fakeStore())).toBeNull();
  });

  it('sparar ett första rekord och läser det igen', () => {
    const store = fakeStore();
    expect(saveBest(store, 420)).toBe(true);
    expect(loadBest(store)).toBe(420);
  });

  it('skriver bara över med högre poäng', () => {
    const store = fakeStore();
    saveBest(store, 420);
    expect(saveBest(store, 300)).toBe(false);
    expect(loadBest(store)).toBe(420);
    expect(saveBest(store, 500)).toBe(true);
    expect(loadBest(store)).toBe(500);
  });

  it('noll poäng blir aldrig rekord', () => {
    const store = fakeStore();
    expect(saveBest(store, 0)).toBe(false);
    expect(loadBest(store)).toBeNull();
  });

  it('struntar i trasiga värden', () => {
    const store = fakeStore();
    store.data.set('skynda-dig:best', 'banan');
    expect(loadBest(store)).toBeNull();
  });

  it('fungerar utan lagring och med lagring som kastar fel', () => {
    expect(loadBest(null)).toBeNull();
    expect(saveBest(null, 100)).toBe(true);
    expect(loadBest(brokenStore)).toBeNull();
    expect(saveBest(brokenStore, 100)).toBe(true);
  });
});
