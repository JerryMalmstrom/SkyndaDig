import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROOM_BOUNDS } from '../src/render/room';
import { CAMERA_TARGET, FIT_MARGIN, placeCamera, projectToScreen } from '../src/render/scene';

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

describe('projectToScreen: världspunkt till bildpunkter i fönstret', () => {
  const T = CAMERA_TARGET;

  it.each([
    [1280, 720],
    [390, 844],
  ])('kamerans mål hamnar mitt i fönstret (%i×%i)', (width, height) => {
    const point = projectToScreen(cameraFor(width / height), width, height, T.x, T.y, T.z);
    expect(point.x).toBeCloseTo(width / 2, 6);
    expect(point.y).toBeCloseTo(height / 2, 6);
    expect(point.visible).toBe(true);
  });

  it('en punkt till höger i rummet hamnar till höger, en högre upp hamnar högre upp', () => {
    const camera = cameraFor(1280 / 720);
    const middle = projectToScreen(camera, 1280, 720, 0, 0, 0);
    const right = projectToScreen(camera, 1280, 720, 5, 0, 0);
    const left = projectToScreen(camera, 1280, 720, -5, 0, 0);
    expect(right.x).toBeGreaterThan(middle.x + 100);
    expect(left.x).toBeLessThan(middle.x - 100);
    expect(right.y).toBeCloseTo(middle.y, 6);
    // Skärmens y växer nedåt: det som är högt upp i rummet har lägre y.
    expect(projectToScreen(camera, 1280, 720, 0, 2, 0).y).toBeLessThan(middle.y - 20);
    // Och det som är närmare kameran (söderut) ligger längre ned i bilden.
    expect(projectToScreen(camera, 1280, 720, 0, 0, 4).y).toBeGreaterThan(middle.y + 20);
  });

  it('fönstrets storlek skalar resultatet', () => {
    const camera = cameraFor(16 / 9);
    const small = projectToScreen(camera, 640, 360, 4, 1.9, -2);
    const large = projectToScreen(camera, 1280, 720, 4, 1.9, -2);
    expect(large.x).toBeCloseTo(small.x * 2, 6);
    expect(large.y).toBeCloseTo(small.y * 2, 6);
  });

  it('hela rummet hamnar innanför fönstret', () => {
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      const camera = cameraFor(width / height);
      for (const corner of corners()) {
        const point = projectToScreen(camera, width, height, corner.x, corner.y, corner.z);
        expect(point.visible).toBe(true);
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(width);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(height);
      }
    }
  });

  it('en punkt bakom kameran syns inte', () => {
    const camera = cameraFor(16 / 9);
    const behind = camera.position.clone().multiplyScalar(2).sub(T);
    expect(projectToScreen(camera, 1280, 720, behind.x, behind.y, behind.z).visible).toBe(false);
  });
});
