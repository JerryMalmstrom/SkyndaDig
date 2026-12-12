import * as THREE from 'three';
import { isBlank, samplePoints, type GraphicsMode, type Rgb } from './diagnostics';
import { ROOM_BOUNDS } from './room';

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  resize(): void;
  render(): void;
  /** Ritar en bild och kontrollerar om något av rummet syns. Sant betyder tom bild. */
  looksBlank(): boolean;
  /** Grafikkort och läge, för felsökning. */
  describe(): string;
}

const BACKGROUND = 0x1e293b;

const FOV = 30;
/** Punkten i rummet som kameran tittar på. */
const TARGET = new THREE.Vector3(0, 0.6, 0);
/** Riktning från målet upp mot kameran: snett ovanifrån, från sydsidan. */
const VIEW_DIRECTION = new THREE.Vector3(0, 1, 0.72).normalize();
/** Så stor del av bilden (från mitten till kanten) som rummet får fylla. */
export const FIT_MARGIN = 0.88;
/** Så långt bortom kamerans mål som något fortfarande ritas. Rummet ryms med god marginal. */
const FAR_MARGIN = 30;

/** Three.js kräver WebGL 2. Det äldre WebGL 1 räcker inte. */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

/** Kamerans axlar: höger, uppåt i bilden, och från målet mot kameran. */
const CAMERA_RIGHT = new THREE.Vector3(1, 0, 0);
const CAMERA_UP = new THREE.Vector3().crossVectors(VIEW_DIRECTION, CAMERA_RIGHT).normalize();

/** Rummets åtta yttre hörn, räknat från kamerans mål. */
const FIT_CORNERS: readonly THREE.Vector3[] = [ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX].flatMap((x) =>
  [ROOM_BOUNDS.minY, ROOM_BOUNDS.maxY].flatMap((y) =>
    [ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ].map((z) => new THREE.Vector3(x, y, z).sub(TARGET)),
  ),
);

/**
 * Avstånd som krävs för att hela rummet ska synas vid ett visst bildformat (bredd / höjd).
 * Varje hörn ska hamna innanför marginalen både i sidled och i höjdled. Hörn som ligger
 * närmare kameran ser större ut, så alla åtta räknas var för sig.
 */
export function cameraDistance(aspect: number): number {
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * FIT_MARGIN;
  const tanH = tanV * aspect;
  let distance = 0;
  for (const corner of FIT_CORNERS) {
    const toward = corner.dot(VIEW_DIRECTION);
    const sideways = Math.abs(corner.dot(CAMERA_RIGHT));
    const upward = Math.abs(corner.dot(CAMERA_UP));
    distance = Math.max(distance, toward + sideways / tanH, toward + upward / tanV);
  }
  return distance;
}

/** Ställer kameran så att hela rummet syns vid bildformatet `aspect` (bredd / höjd). */
export function placeCamera(camera: THREE.PerspectiveCamera, aspect: number): void {
  camera.aspect = aspect;
  const distance = cameraDistance(aspect);
  camera.position.copy(TARGET).addScaledVector(VIEW_DIRECTION, distance);
  camera.lookAt(TARGET);
  // I smala fönster backar kameran långt. Låt siktdjupet följa med så att rummet inte klipps.
  camera.far = distance + FAR_MARGIN;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export function createScene(canvas: HTMLCanvasElement, mode: GraphicsMode = 'full'): SceneContext {
  const simple = mode === 'enkel';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !simple });
  renderer.setPixelRatio(simple ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !simple;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-4, 12, 6);
  sun.castShadow = !simple;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 8;
  sun.shadow.camera.bottom = -8;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 30;
  scene.add(sun);

  const resize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    placeCamera(camera, width / height);
  };
  window.addEventListener('resize', resize);
  resize();

  const render = (): void => renderer.render(scene, camera);

  const looksBlank = (): boolean => {
    // Bilden måste läsas direkt efter att den ritats, innan webbläsaren visar den.
    render();
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const samples: Rgb[] = samplePoints(gl.drawingBufferWidth, gl.drawingBufferHeight).map(
      ({ x, y }) => {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return [pixel[0], pixel[1], pixel[2]];
      },
    );
    // Bakgrundsfärgen kommer ut på skärmen precis som den är skriven här.
    return isBlank(samples, [(BACKGROUND >> 16) & 255, (BACKGROUND >> 8) & 255, BACKGROUND & 255]);
  };

  const describe = (): string => {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'okänt grafikkort';
    return `${card}, ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}, grafik: ${mode}`;
  };

  return { scene, camera, renderer, resize, render, looksBlank, describe };
}
