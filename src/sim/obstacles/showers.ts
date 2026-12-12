import { CONFIG } from '../../config';
import type { Rng } from '../rng';

export type Occupant = 'none' | 'npc' | 'player';

export interface Booth {
  occupant: Occupant;
  /** Sekunder kvar för en lagkamrat som duschar. */
  busyLeft: number;
  /** Hur länge båset har stått ledigt. */
  freeFor: number;
}

export interface ShowersState {
  booths: Booth[];
  coldPlanned: boolean;
  /** Andel av duschen (0–1) där vattnet blir kallt. */
  coldAt: number;
  coldLeft: number;
  coldDone: boolean;
}

export function initShowers(rng: Rng): ShowersState {
  const c = CONFIG.showers;
  const busyCount = rng.int(c.initialBusyMin, c.initialBusyMax);
  const indices = Array.from({ length: c.count }, (_, i) => i);
  const busy = new Set(rng.shuffle(indices).slice(0, busyCount));
  const booths: Booth[] = indices.map((i) =>
    busy.has(i)
      ? { occupant: 'npc', busyLeft: rng.range(c.initialTimeMin, c.initialTimeMax), freeFor: 0 }
      : { occupant: 'none', busyLeft: 0, freeFor: 0 },
  );
  return {
    booths,
    coldPlanned: rng.chance(c.coldChance),
    coldAt: rng.range(0.3, 0.7),
    coldLeft: 0,
    coldDone: false,
  };
}

export function updateShowers(s: ShowersState, dt: number, rng: Rng): void {
  const c = CONFIG.showers;
  for (const booth of s.booths) {
    if (booth.occupant === 'npc') {
      booth.busyLeft -= dt;
      if (booth.busyLeft <= 0) {
        booth.occupant = 'none';
        booth.busyLeft = 0;
        booth.freeFor = 0;
      }
    } else if (booth.occupant === 'none') {
      booth.freeFor += dt;
      if (booth.freeFor >= c.freeGrace && rng.chance(c.npcTakeRate * dt)) {
        booth.occupant = 'npc';
        booth.busyLeft = rng.range(c.npcTimeMin, c.npcTimeMax);
      }
    }
  }
}

export function isBoothFree(s: ShowersState, index: number): boolean {
  return s.booths[index].occupant === 'none';
}

export function enterBooth(s: ShowersState, index: number): boolean {
  if (!isBoothFree(s, index)) return false;
  s.booths[index].occupant = 'player';
  return true;
}

export function leaveBooth(s: ShowersState, index: number): void {
  const booth = s.booths[index];
  if (booth.occupant !== 'player') return;
  booth.occupant = 'none';
  booth.freeFor = 0;
}

/**
 * Anropas varje bild medan spelaren duschar. `progress01` är hur långt
 * duschen har kommit (0–1). Vattnet kan bli kallt högst en gång per runda.
 */
export function tickColdWater(
  s: ShowersState,
  progress01: number,
  dt: number,
): { paused: boolean; started: boolean } {
  if (s.coldLeft > 0) {
    s.coldLeft = Math.max(0, s.coldLeft - dt);
    return { paused: true, started: false };
  }
  if (s.coldPlanned && !s.coldDone && progress01 >= s.coldAt) {
    s.coldDone = true;
    s.coldLeft = CONFIG.showers.coldPause;
    return { paused: true, started: true };
  }
  return { paused: false, started: false };
}
