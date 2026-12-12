import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPuddle, createSock, createVisionCone, HIDING_DECOR } from '../src/render/props';
import { dist } from '../src/sim/geometry';
import { COLLIDERS, HIDING_SPOTS, ROOM } from '../src/sim/layout';
import type { Rect, Vec2 } from '../src/sim/types';

const inside = (pos: Vec2, rect: Rect): boolean =>
  pos.x > rect.minX && pos.x < rect.maxX && pos.z > rect.minZ && pos.z < rect.maxZ;

const materialOf = (mesh: THREE.Mesh): THREE.Material => mesh.material as THREE.Material;

describe('gömställenas rekvisita', () => {
  it('har ett föremål per gömställe', () => {
    expect(HIDING_DECOR.length).toBe(HIDING_SPOTS.length);
  });

  it('går att bygga', () => {
    for (const decor of HIDING_DECOR) expect(decor.build()).toBeInstanceOf(THREE.Object3D);
  });

  it('står på fritt golv, inte inne i en bänk eller vägg', () => {
    HIDING_DECOR.forEach((decor, i) => {
      for (const pos of [decor.prop, decor.sock]) {
        expect(inside(pos, ROOM), `gömställe ${i} ligger i rummet`).toBe(true);
        for (const collider of COLLIDERS) {
          expect(inside(pos, collider), `gömställe ${i} är inte begravt`).toBe(false);
        }
      }
    });
  });

  it('står nära sitt gömställe, med strumptån intill föremålet', () => {
    HIDING_DECOR.forEach((decor, i) => {
      const spot = HIDING_SPOTS[i].pos;
      expect(dist(decor.prop, spot), `föremål ${i}`).toBeLessThanOrEqual(CONFIG.player.interactRange);
      expect(dist(decor.sock, spot), `strumpa ${i}`).toBeLessThanOrEqual(CONFIG.player.interactRange);
      expect(dist(decor.sock, decor.prop), `strumpa ${i} vid föremålet`).toBeLessThan(0.8);
    });
  });
});

describe('strumptån', () => {
  it('har en klar färg som syns mot det ljusa golvet, inte vit', () => {
    const color = (createSock().material as THREE.MeshLambertMaterial).color;
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    expect(hsl.s, 'mättnad').toBeGreaterThan(0.6);
    expect(hsl.l, 'ljushet').toBeLessThan(0.7);
  });
});

describe('genomskinliga föremål', () => {
  const halfAngle = (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
  const cone = (): THREE.Mesh =>
    createVisionCone(CONFIG.parent.coneRange, halfAngle, CONFIG.parent.closeRange);

  it('skriver inte till djupbufferten, så att de inte släcker varandra', () => {
    for (const mesh of [createPuddle(0.6), cone()]) {
      expect(materialOf(mesh).transparent).toBe(true);
      expect(materialOf(mesh).depthWrite).toBe(false);
    }
  });

  it('synfältet ritas efter pölarna så att pölarna syns genom det', () => {
    expect(cone().renderOrder).toBeGreaterThan(createPuddle(0.6).renderOrder);
  });

  it('pölar delar geometri och material så att inget läcker mellan rundorna', () => {
    const a = createPuddle(0.6);
    const b = createPuddle(0.6);
    expect(a.geometry).toBe(b.geometry);
    expect(a.material).toBe(b.material);
  });

  it('pölen får den radie som efterfrågas', () => {
    const size = new THREE.Box3().setFromObject(createPuddle(0.6)).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1.2, 2);
    expect(size.z).toBeCloseTo(1.2, 2);
    expect(size.y).toBeCloseTo(0, 5);
  });

  it('synfältet ligger platt på golvet och omfattar närzonen runt föräldern', () => {
    const range = CONFIG.parent.coneRange;
    const close = CONFIG.parent.closeRange;
    const bounds = new THREE.Box3().setFromObject(cone());
    // Kilen pekar åt +x och är range lång; närzonen sticker ut closeRange åt alla håll.
    expect(bounds.max.x).toBeCloseTo(range, 2);
    expect(bounds.min.x).toBeCloseTo(-close, 2);
    expect(bounds.max.z).toBeCloseTo(range * Math.sin(halfAngle), 1);
    expect(bounds.min.z).toBeCloseTo(-range * Math.sin(halfAngle), 1);
    expect(bounds.max.y - bounds.min.y).toBeCloseTo(0, 5);
  });

  it('närzonen kapas vid väggen bakom föräldern', () => {
    const range = CONFIG.parent.coneRange;
    const close = CONFIG.parent.closeRange;
    const mesh = createVisionCone(range, halfAngle, close, 0.5);
    const bounds = new THREE.Box3().setFromObject(mesh);
    expect(bounds.min.x).toBeCloseTo(-0.5, 2);
    expect(bounds.max.x).toBeCloseTo(range, 2);
    // Åt sidorna är närzonen hel, och kilen är bredare än så längre in i rummet.
    const positions = mesh.geometry.getAttribute('position');
    let widestNearParent = 0;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getX(i) < 0.01) widestNearParent = Math.max(widestNearParent, Math.abs(positions.getY(i)));
    }
    expect(widestNearParent).toBeCloseTo(close, 2);
  });
});
