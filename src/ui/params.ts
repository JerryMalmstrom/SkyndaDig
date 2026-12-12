import { CONFIG } from '../config';
import { toGraphicsMode, type GraphicsMode } from '../render/diagnostics';

/** Kortaste och längsta runda som går att be om med ?tid= i adressen. */
export const MIN_ROUND_SECONDS = 10;
export const MAX_ROUND_SECONDS = 600;

/**
 * Fröet ur adressen (?seed=123), eller null om det saknas eller inte är ett tal.
 * Talet görs om till samma heltal som slumpgeneratorn räknar med, så att det som
 * visas på resultatskärmen går att skriva in i adressen igen.
 */
export function parseSeed(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value >>> 0 : null;
}

/** Fröet från adressen eller ett slumpat. */
export function pickSeed(search: string, random: () => number = Math.random): number {
  return parseSeed(search) ?? Math.floor(random() * 2 ** 31);
}

/**
 * Rundans längd i hela sekunder ur adressen (?tid=60). Till för provspelning och snabba
 * tester. Hålls mellan 10 och 600 sekunder. Saknas talet eller är det ogiltigt gäller
 * `fallback`.
 */
export function parseRoundSeconds(search: string, fallback: number = CONFIG.roundSeconds): number {
  const raw = new URLSearchParams(search).get('tid');
  if (raw === null || !/^[+-]?\d+$/.test(raw.trim())) return fallback;
  return Math.min(MAX_ROUND_SECONDS, Math.max(MIN_ROUND_SECONDS, Number(raw.trim())));
}

/**
 * Grafikläget ur adressen. `?grafik=enkel` stänger av skuggor och kantutjämning, för
 * datorer där den vanliga 3D-bilden inte går att rita eller går för långsamt. Övriga
 * värden (`bevara`, `alfa`, `kopia`) är till för felsökning, se diagnossidan.
 */
export function parseGraphics(search: string): GraphicsMode {
  return toGraphicsMode(new URLSearchParams(search).get('grafik'));
}

/** `?diagnos=1` visar en ruta med uppgifter om grafiken, för felsökning. */
export function parseDiagnose(search: string): boolean {
  return new URLSearchParams(search).get('diagnos') === '1';
}
