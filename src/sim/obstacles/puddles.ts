import { CONFIG } from '../../config';
import { dist } from '../geometry';
import { PUDDLE_ZONES } from '../layout';
import type { Rng } from '../rng';
import type { Vec2 } from '../types';

export interface PuddlesState {
  puddles: Vec2[];
}

export function initPuddles(rng: Rng): PuddlesState {
  const c = CONFIG.puddles;
  const wanted = rng.int(c.min, c.max);
  const puddles: Vec2[] = [];
  for (let attempt = 0; attempt < 200 && puddles.length < wanted; attempt++) {
    const zone = rng.pick(PUDDLE_ZONES);
    const candidate = { x: rng.range(zone.minX, zone.maxX), z: rng.range(zone.minZ, zone.maxZ) };
    if (puddles.every((p) => dist(p, candidate) >= c.minSpacing)) puddles.push(candidate);
  }
  return { puddles };
}

export function onPuddle(s: PuddlesState, pos: Vec2): boolean {
  return s.puddles.some((p) => dist(p, pos) < CONFIG.puddles.radius);
}
