import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { circleHitsRect, dist, pointInRect } from '../src/sim/geometry';
import {
  BAG,
  BOOTH_STATIONS,
  CHATTY_HOME,
  COLLIDERS,
  DOOR,
  HIDING_SPOTS,
  NPC_AREA,
  PLAYER_START,
  PUDDLE_ZONES,
  ROOM,
  SHOWER_ZONE_X,
  SPOT,
  TRUNK,
} from '../src/sim/layout';
import type { Vec2 } from '../src/sim/types';

const r = CONFIG.player.radius;

function standable(pos: Vec2): boolean {
  const insideRoom =
    pos.x >= ROOM.minX + r && pos.x <= ROOM.maxX - r && pos.z >= ROOM.minZ + r && pos.z <= ROOM.maxZ - r;
  return insideRoom && !COLLIDERS.some((rect) => circleHitsRect(pos, r, rect));
}

describe('layout', () => {
  it('alla platser går att stå på', () => {
    const places: Vec2[] = [
      SPOT,
      TRUNK,
      BAG,
      DOOR,
      PLAYER_START,
      ...BOOTH_STATIONS,
      ...HIDING_SPOTS.map((spot) => spot.pos),
    ];
    for (const place of places) expect(standable(place), JSON.stringify(place)).toBe(true);
  });

  it('har tre duschbås i duschdelen', () => {
    expect(BOOTH_STATIONS).toHaveLength(CONFIG.showers.count);
    for (const station of BOOTH_STATIONS) expect(station.x).toBeGreaterThanOrEqual(SHOWER_ZONE_X);
  });

  it('har sex gömställen med namn och kommentar', () => {
    expect(HIDING_SPOTS).toHaveLength(6);
    for (const spot of HIDING_SPOTS) {
      expect(spot.name.length).toBeGreaterThan(0);
      expect(spot.emptyLine.length).toBeGreaterThan(0);
    }
  });

  it('platserna ligger tillräckligt långt isär för att inte blandas ihop', () => {
    const stations: Vec2[] = [SPOT, TRUNK, BAG, ...BOOTH_STATIONS, ...HIDING_SPOTS.map((s) => s.pos)];
    for (let i = 0; i < stations.length; i++) {
      for (let j = i + 1; j < stations.length; j++) {
        expect(dist(stations[i], stations[j])).toBeGreaterThanOrEqual(1.1);
      }
    }
  });

  it('den pratglada lagkamraten bor i huvudrummet', () => {
    expect(pointInRect(CHATTY_HOME, NPC_AREA)).toBe(true);
    expect(NPC_AREA.maxX).toBeLessThan(SHOWER_ZONE_X);
  });

  it('pölzonerna ligger i rummet och krockar inte med inredningen', () => {
    for (const zone of PUDDLE_ZONES) {
      const corners: Vec2[] = [
        { x: zone.minX, z: zone.minZ },
        { x: zone.maxX, z: zone.minZ },
        { x: zone.minX, z: zone.maxZ },
        { x: zone.maxX, z: zone.maxZ },
      ];
      for (const corner of corners) expect(standable(corner), JSON.stringify(corner)).toBe(true);
    }
  });
});
