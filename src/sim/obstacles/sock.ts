import type { Rng } from '../rng';

export interface SockState {
  /** Index i HIDING_SPOTS där den borttappade strumpan ligger. */
  hiddenAt: number;
  searched: boolean[];
  found: boolean;
}

export type SearchResult = 'found' | 'empty' | 'already';

export function initSock(rng: Rng, spotCount: number): SockState {
  return {
    hiddenAt: rng.int(0, spotCount - 1),
    searched: Array.from({ length: spotCount }, () => false),
    found: false,
  };
}

export function searchSpot(s: SockState, index: number): SearchResult {
  if (s.found || s.searched[index]) return 'already';
  s.searched[index] = true;
  if (index === s.hiddenAt) {
    s.found = true;
    return 'found';
  }
  return 'empty';
}
