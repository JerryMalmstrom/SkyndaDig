/** Det minsta vi behöver av localStorage, så att det går att testa utan webbläsare. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const BEST_KEY = 'skynda-dig:best';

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

export function loadBest(store: KeyValueStore | null): number | null {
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

/** Sparar poängen om den är ett nytt rekord. Returnerar true vid nytt rekord. */
export function saveBest(store: KeyValueStore | null, points: number): boolean {
  if (points <= 0) return false;
  const best = loadBest(store);
  if (best !== null && points <= best) return false;
  try {
    store?.setItem(BEST_KEY, String(points));
  } catch {
    // Går det inte att spara spelar vi vidare utan rekord.
  }
  return true;
}
