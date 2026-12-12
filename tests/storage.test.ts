import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeyValueStore } from '../src/ui/storage';

// Modulen håller ett reservrekord i minnet. Ladda den på nytt för varje test,
// som vid ett nytt besök.
let loadBest: typeof import('../src/ui/storage').loadBest;
let saveBest: typeof import('../src/ui/storage').saveBest;

beforeEach(async () => {
  vi.resetModules();
  ({ loadBest, saveBest } = await import('../src/ui/storage'));
});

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

/** Går att läsa men inte att skriva till, som när lagringen är full. */
function fullStore(best: number): KeyValueStore {
  return {
    getItem: () => String(best),
    setItem: () => {
      throw new Error('fullt');
    },
  };
}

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
    expect(saveBest(null, 0)).toBe(false);
    expect(loadBest(null)).toBeNull();
  });

  it('struntar i trasiga värden', () => {
    const store = fakeStore();
    store.data.set('skynda-dig:best', 'banan');
    expect(loadBest(store)).toBeNull();
  });

  it('en fungerande lagring lämnar inget kvar i minnet', () => {
    saveBest(fakeStore(), 420);
    expect(loadBest(fakeStore())).toBeNull();
    expect(loadBest(null)).toBeNull();
  });

  for (const [name, store] of [
    ['utan lagring', null],
    ['med lagring som kastar fel', brokenStore],
  ] as const) {
    describe(name, () => {
      it('har inget rekord från början', () => {
        expect(loadBest(store)).toBeNull();
      });

      it('minns rekordet under besöket', () => {
        expect(saveBest(store, 100)).toBe(true);
        expect(loadBest(store)).toBe(100);
      });

      it('samma eller lägre poäng är inte ett nytt rekord', () => {
        saveBest(store, 100);
        expect(saveBest(store, 100)).toBe(false);
        expect(saveBest(store, 60)).toBe(false);
        expect(loadBest(store)).toBe(100);
      });

      it('högre poäng är ett nytt rekord', () => {
        saveBest(store, 100);
        expect(saveBest(store, 150)).toBe(true);
        expect(loadBest(store)).toBe(150);
      });
    });
  }

  it('lagring som går att läsa men inte skriva: rekordet hålls i minnet', () => {
    const store = fullStore(200);
    expect(loadBest(store)).toBe(200);
    expect(saveBest(store, 150)).toBe(false);
    expect(saveBest(store, 300)).toBe(true);
    expect(loadBest(store)).toBe(300);
    expect(saveBest(store, 300)).toBe(false);
    expect(saveBest(store, 250)).toBe(false);
  });
});
