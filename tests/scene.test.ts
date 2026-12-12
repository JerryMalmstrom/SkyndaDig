import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROOM_BOUNDS } from '../src/render/room';
import { FIT_MARGIN, placeCamera } from '../src/render/scene';

// Bildformat (bredd / höjd) från stående mobil till mycket bred skärm. 1,37 är ett vanligt
// webbläsarfönster med utvecklarverktygen öppna – där klipptes väggarna tidigare.
const ASPECTS = [0.4, 0.46, 0.56, 0.75, 1, 1.2, 1.37, 1.4, 1.6, 1.78, 2.2, 3];

/** Rummets åtta yttre hörn (väggarnas utsida, golv och väggkrön). */
function corners(): THREE.Vector3[] {
  const b = ROOM_BOUNDS;
  const result: THREE.Vector3[] = [];
  for (const x of [b.minX, b.maxX]) {
    for (const y of [b.minY, b.maxY]) {
      for (const z of [b.minZ, b.maxZ]) result.push(new THREE.Vector3(x, y, z));
    }
  }
  return result;
}

function cameraFor(aspect: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  placeCamera(camera, aspect);
  return camera;
}

/** Största avståndet från bildens mitt (0 = mitten, 1 = kanten) bland rummets hörn. */
function largestExtent(camera: THREE.PerspectiveCamera): number {
  let largest = 0;
  for (const corner of corners()) {
    const ndc = corner.clone().project(camera);
    largest = Math.max(largest, Math.abs(ndc.x), Math.abs(ndc.y));
  }
  return largest;
}

describe('kameran', () => {
  it.each(ASPECTS)('hela rummet ryms i bild vid bildformat %s', (aspect) => {
    expect(largestExtent(cameraFor(aspect))).toBeLessThanOrEqual(FIT_MARGIN + 1e-6);
  });

  it.each(ASPECTS)('rummet fyller bilden så långt marginalen tillåter vid bildformat %s', (aspect) => {
    expect(largestExtent(cameraFor(aspect))).toBeGreaterThan(FIT_MARGIN - 0.01);
  });

  it.each(ASPECTS)('inget hörn hamnar bortom siktdjupet vid bildformat %s', (aspect) => {
    const camera = cameraFor(aspect);
    for (const corner of corners()) {
      const depth = -corner.clone().applyMatrix4(camera.matrixWorldInverse).z;
      expect(depth).toBeGreaterThan(camera.near);
      expect(depth).toBeLessThan(camera.far);
    }
  });
});
