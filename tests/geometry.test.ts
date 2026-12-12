import { describe, expect, it } from 'vitest';
import { circleHitsRect, clamp, dist, pointInRect } from '../src/sim/geometry';

const rect = { minX: 0, maxX: 2, minZ: 0, maxZ: 1 };

describe('geometry', () => {
  it('dist mäter avståndet på golvet', () => {
    expect(dist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
  });

  it('clamp håller värdet inom gränserna', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it('pointInRect räknar kanten som inuti', () => {
    expect(pointInRect({ x: 2, z: 1 }, rect)).toBe(true);
    expect(pointInRect({ x: 2.1, z: 1 }, rect)).toBe(false);
  });

  it('circleHitsRect träffar när cirkeln överlappar rektangeln', () => {
    expect(circleHitsRect({ x: 1, z: 0.5 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.2, z: 0.5 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.4, z: 0.5 }, 0.3, rect)).toBe(false);
  });

  it('circleHitsRect tar hänsyn till hörn', () => {
    // Hörnet (2, 1) ligger 0,28 från (2.2, 1.2) men 0,42 från (2.3, 1.3).
    expect(circleHitsRect({ x: 2.2, z: 1.2 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.3, z: 1.3 }, 0.3, rect)).toBe(false);
  });
});
