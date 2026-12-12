import type { Rect, Vec2 } from './types';

// Rummet sett uppifrån. x går åt höger, z går mot kameran. Origo är mitt i rummet.
export const ROOM: Rect = { minX: -7, maxX: 7, minZ: -5, maxZ: 5 };

/** x >= detta är duschdelen, som inte syns från dörren. */
export const SHOWER_ZONE_X = 4;

export const BENCH_NORTH: Rect = { minX: -6, maxX: 3, minZ: -5, maxZ: -4.4 };
export const BENCH_SOUTH: Rect = { minX: -6, maxX: 3, minZ: 4.4, maxZ: 5 };
export const PARTITION: Rect = { minX: 3.9, maxX: 4.1, minZ: -5, maxZ: 1.5 };
export const BOOTH_BLOCK: Rect = { minX: 5.8, maxX: 7, minZ: -4.5, maxZ: 1.5 };
export const COLLIDERS: readonly Rect[] = [BENCH_NORTH, BENCH_SOUTH, PARTITION, BOOTH_BLOCK];

/** Lagkamrater håller sig i huvudrummet och kan inte gå in i duschdelen. */
export const NPC_AREA: Rect = { minX: -6.4, maxX: 3.4, minZ: -3.9, maxZ: 3.9 };

export const BOOTH_Z: readonly number[] = [-3.5, -1.5, 0.5];
export const BOOTH_STATIONS: readonly Vec2[] = BOOTH_Z.map((z) => ({ x: 5.3, z }));

export const SPOT: Vec2 = { x: 0, z: -3.9 };
export const TRUNK: Vec2 = { x: 1.5, z: -3.9 };
export const BAG: Vec2 = { x: -1.5, z: -3.9 };
export const DOOR: Vec2 = { x: -6.6, z: 0 };
export const PARENT_POS: Vec2 = { x: -6.5, z: 0 };
export const PLAYER_START: Vec2 = { x: 0, z: -3 };
export const CHATTY_HOME: Vec2 = { x: -3, z: 3.8 };

export interface HidingSpot {
  pos: Vec2;
  name: string;
  emptyLine: string;
}

export const HIDING_SPOTS: readonly HidingSpot[] = [
  { pos: { x: -4, z: 3.9 }, name: 'under södra bänken', emptyLine: 'Bara en gammal tejprulle.' },
  { pos: { x: -4.5, z: -3.9 }, name: 'i Elias trunk', emptyLine: 'Usch, bara Elias svettiga handskar.' },
  { pos: { x: 3.3, z: 3.9 }, name: 'bakom soptunnan', emptyLine: 'Ett bananskal. Ingen strumpa.' },
  { pos: { x: 2.7, z: -3.9 }, name: 'under norra bänken', emptyLine: 'En puck och lite damm.' },
  { pos: { x: 4.8, z: 4.3 }, name: 'vid duscharna', emptyLine: 'En tom schampoflaska.' },
  { pos: { x: -6.3, z: -3.9 }, name: 'i hörnet vid dörren', emptyLine: 'Någons borttappade vattenflaska.' },
];

/** Här kan vattenpölar hamna: framför skiljeväggen och i duschgången. */
export const PUDDLE_ZONES: readonly Rect[] = [
  { minX: 1, maxX: 3.3, minZ: -3, maxZ: 3.5 },
  { minX: 4.7, maxX: 5.3, minZ: -3.8, maxZ: 4 },
];
