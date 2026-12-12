/** Det minsta vi behöver av localStorage, så att det går att testa utan webbläsare. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const BEST_KEY = 'skynda-dig:best';

/**
 * Reserv när rekordet inte går att spara (privat läge, full eller avstängd lagring):
 * då minns vi det åtminstone så länge sidan är öppen. Annars skulle varje vinst
 * se ut som ett nytt rekord.
 */
let memoryBest: number | null = null;

/** localStorage om det går att använda, annars null (t.ex. i privat läge). */
export function safeLocalStorage(): KeyValueStore | null {
  try {
    const store = window.localStorage;
    store.setItem('skynda-dig:test', '1');
    return store;
  } catch {
    return null;
  }
}

function readStored(store: KeyValueStore | null): number | null {
  if (!store) return null;
  try {
    const raw = store.getItem(BEST_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

/** Bästa poängen hittills: den sparade, eller den i minnet om den är högre. */
export function loadBest(store: KeyValueStore | null): number | null {
  const stored = readStored(store);
  if (stored === null) return memoryBest;
  return memoryBest === null ? stored : Math.max(stored, memoryBest);
}

/** Sparar poängen om den är ett nytt rekord. Returnerar true vid nytt rekord. */
export function saveBest(store: KeyValueStore | null, points: number): boolean {
  if (points <= 0) return false;
  const best = loadBest(store);
  if (best !== null && points <= best) return false;
  let saved = false;
  try {
    if (store) {
      store.setItem(BEST_KEY, String(points));
      saved = true;
    }
  } catch {
    // Hanteras nedan.
  }
  // Går det inte att spara minns vi rekordet tills sidan stängs.
  if (!saved) memoryBest = points;
  return true;
}
