import { CONFIG } from '../../config';
import { createRng, type Rng } from '../rng';

export type Occupant = 'none' | 'npc' | 'player';

export interface Booth {
  occupant: Occupant;
  /** Sekunder kvar för en lagkamrat som duschar. */
  busyLeft: number;
  /** Hur länge båset har stått ledigt. */
  freeFor: number;
  /** Sekunder från att båset blev ledigt tills en lagkamrat tar det. Gäller bara lediga bås. */
  takeIn: number;
  /** Båsets egen slump, så att duschkön inte beror på bildfrekvensen eller på andra hinder. */
  rng: Rng;
}

export interface ShowersState {
  booths: Booth[];
  coldPlanned: boolean;
  /** Andel av duschen (0–1) där vattnet blir kallt. */
  coldAt: number;
  coldLeft: number;
  coldDone: boolean;
}

/**
 * Slumpar hur länge ett bås står ledigt innan en lagkamrat tar det: minst
 * freeGrace sekunder och därefter i snitt 1/npcTakeRate sekunder till.
 */
export function drawTakeIn(rng: Rng): number {
  const c = CONFIG.showers;
  return c.freeGrace - Math.log(1 - rng.next()) / c.npcTakeRate;
}

export function initShowers(rng: Rng): ShowersState {
  const c = CONFIG.showers;
  const busyCount = rng.int(c.initialBusyMin, c.initialBusyMax);
  const indices = Array.from({ length: c.count }, (_, i) => i);
  const busy = new Set(rng.shuffle(indices).slice(0, busyCount));
  const booths: Booth[] = indices.map((i) => {
    const own = createRng(rng.int(0, 0x7fffffff));
    return busy.has(i)
      ? {
          occupant: 'npc',
          busyLeft: rng.range(c.initialTimeMin, c.initialTimeMax),
          freeFor: 0,
          takeIn: 0,
          rng: own,
        }
      : { occupant: 'none', busyLeft: 0, freeFor: 0, takeIn: drawTakeIn(own), rng: own };
  });
  return {
    booths,
    coldPlanned: rng.chance(c.coldChance),
    coldAt: rng.range(c.coldAtMin, c.coldAtMax),
    coldLeft: 0,
    coldDone: false,
  };
}

/**
 * All slump dras per händelse (ett bås blir ledigt eller upptaget), aldrig per bild.
 * Tid som blir över vid ett byte följer med till nästa läge, så att tidpunkterna
 * inte glider med steglängden.
 */
export function updateShowers(s: ShowersState, dt: number): void {
  const c = CONFIG.showers;
  for (const booth of s.booths) {
    if (booth.occupant === 'npc') {
      booth.busyLeft -= dt;
      if (booth.busyLeft <= 0) {
        booth.occupant = 'none';
        booth.freeFor = Math.max(0, -booth.busyLeft);
        booth.busyLeft = 0;
        booth.takeIn = drawTakeIn(booth.rng);
      }
    } else if (booth.occupant === 'none') {
      booth.freeFor += dt;
      if (booth.freeFor >= booth.takeIn) {
        const late = booth.freeFor - booth.takeIn;
        booth.occupant = 'npc';
        booth.busyLeft = booth.rng.range(c.npcTimeMin, c.npcTimeMax) - late;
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
  booth.takeIn = drawTakeIn(booth.rng);
  // En påbörjad kallvattenpaus ska inte följa med till nästa dusch.
  s.coldLeft = 0;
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
