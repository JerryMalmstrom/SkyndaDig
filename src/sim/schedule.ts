import type { Rng } from './rng';

/**
 * Slumpar `count` tidpunkter i [earliest, latest], sorterade,
 * med minst `minGap` sekunder mellan varje.
 */
export function scheduleTimes(
  rng: Rng,
  count: number,
  earliest: number,
  latest: number,
  minGap: number,
): number[] {
  const slack = latest - earliest - minGap * (count - 1);
  if (slack < 0) throw new Error('scheduleTimes: tidsfönstret är för litet');
  const offsets = Array.from({ length: count }, () => rng.next() * slack).sort((a, b) => a - b);
  return offsets.map((offset, i) => earliest + offset + i * minGap);
}
