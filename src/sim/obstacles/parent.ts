import { CONFIG } from '../../config';
import { PARENT_POS, SHOWER_ZONE_X } from '../layout';
import type { Rng } from '../rng';
import { scheduleTimes } from '../schedule';
import type { Vec2 } from '../types';

export type ParentPhase = 'away' | 'warning' | 'watching' | 'talking';

export interface ParentState {
  /** Tidpunkter (sekunder in i rundan) då det knackar på dörren. */
  schedule: number[];
  nextVisit: number;
  phase: ParentPhase;
  phaseLeft: number;
  line: string;
}

export type ParentEvent = { type: 'knock' } | { type: 'caught'; line: string } | null;

export const PARENT_LINES: readonly string[] = [
  'Har du druckit vatten?',
  'Glöm inte mössan!',
  'Får jag ta en bild?',
  'Har du packat skridskoskydden?',
  'Kom ihåg att tacka tränaren!',
];

export function initParent(rng: Rng): ParentState {
  const c = CONFIG.parent;
  return {
    schedule: scheduleTimes(rng, c.visits, c.earliest, c.latest, c.minGap),
    nextVisit: 0,
    phase: 'away',
    phaseLeft: 0,
    line: '',
  };
}

/** Den som står så här nära föräldern syns alltid, oavsett riktning. */
const CLOSE_RANGE = 1.2;

/** Föräldern står i dörren och tittar in i rummet (+x). Duschdelen syns inte. */
export function parentSees(pos: Vec2): boolean {
  if (pos.x >= SHOWER_ZONE_X) return false;
  const dx = pos.x - PARENT_POS.x;
  const dz = pos.z - PARENT_POS.z;
  const distance = Math.hypot(dx, dz);
  if (distance > CONFIG.parent.coneRange) return false;
  if (distance < CLOSE_RANGE) return true;
  const angle = Math.atan2(Math.abs(dz), dx);
  return angle <= (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
}

export function parentBlocksDoor(s: ParentState): boolean {
  return s.phase === 'watching' || s.phase === 'talking';
}

export function updateParent(
  s: ParentState,
  dt: number,
  elapsed: number,
  playerPos: Vec2,
  rng: Rng,
): ParentEvent {
  const c = CONFIG.parent;
  switch (s.phase) {
    case 'away':
      if (s.nextVisit < s.schedule.length && elapsed >= s.schedule[s.nextVisit]) {
        s.nextVisit++;
        s.phase = 'warning';
        s.phaseLeft = c.warning;
        return { type: 'knock' };
      }
      return null;
    case 'warning':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) {
        s.phase = 'watching';
        s.phaseLeft = c.stay;
      }
      return null;
    case 'watching':
      if (parentSees(playerPos)) {
        s.phase = 'talking';
        s.phaseLeft = c.stun;
        s.line = rng.pick(PARENT_LINES);
        return { type: 'caught', line: s.line };
      }
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'away';
      return null;
    case 'talking':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'away';
      return null;
  }
}
