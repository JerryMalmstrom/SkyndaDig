import * as THREE from 'three';
import {
  isBlank,
  samplePoints,
  type GraphicsMode,
  type ReportLine,
  type Rgb,
} from './diagnostics';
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
  /** Ritar en bild och samlar allt som kan förklara varför den inte syns. */
  diagnose(): ReportLine[];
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
  const simple = mode !== 'full';
  // I läget `kopia` ritar WebGL i en yta som aldrig visas. Bilden kopieras sedan till
  // den synliga ytan som en vanlig 2D-bild. Det kringgår webbläsare som ritar 3D-bilden
  // men inte får fram den på skärmen.
  // `willReadFrequently` ger en 2D-yta som ligger i vanligt minne i stället för på
  // grafikkortet. Den visas då samma väg som en vanlig bild på en webbsida.
  const copyTo = mode === 'kopia' ? canvas.getContext('2d', { willReadFrequently: true }) : null;
  const glCanvas = copyTo ? document.createElement('canvas') : canvas;
  // Three.js ber alltid om en genomskinlig yta. I läget `opak` skapar vi ytan själva,
  // utan genomskinlighet, så att webbläsaren kan visa den som en vanlig tät bild.
  const opaque =
    mode === 'opak'
      ? glCanvas.getContext('webgl2', { alpha: false, antialias: false, stencil: false })
      : null;
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    ...(opaque ? { context: opaque } : {}),
    antialias: !simple,
    preserveDrawingBuffer: mode === 'bevara',
  });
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
    renderer.setSize(width, height, glCanvas === canvas);
    if (glCanvas !== canvas) {
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    placeCamera(camera, width / height);
  };
  window.addEventListener('resize', resize);
  resize();

  const render = (): void => {
    renderer.render(scene, camera);
    copyTo?.drawImage(glCanvas, 0, 0, canvas.width, canvas.height);
  };

  type Rgba = [number, number, number, number];

  /** Färgerna (r, g, b, alfa) runt mitten av det WebGL just ritade. Läses direkt efter `render`. */
  const drawnColors = (): Rgba[] => {
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    return samplePoints(gl.drawingBufferWidth, gl.drawingBufferHeight).map(({ x, y }) => {
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return [pixel[0], pixel[1], pixel[2], pixel[3]];
    });
  };

  /** Samma punkter, lästa som webbläsaren ser den synliga ytan när den används som bild. */
  const shownColors = (): Rgba[] => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const context = probe.getContext('2d', { willReadFrequently: true });
    if (!context) return [];
    return samplePoints(canvas.width, canvas.height).map(({ x, y }) => {
      context.clearRect(0, 0, 1, 1);
      context.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a];
    });
  };

  const looksBlank = (): boolean => {
    // Bilden måste läsas direkt efter att den ritats, innan webbläsaren visar den.
    render();
    // Bakgrundsfärgen kommer ut på skärmen precis som den är skriven här.
    const colors: Rgb[] = drawnColors().map(([r, g, b]) => [r, g, b]);
    return isBlank(colors, [
      (BACKGROUND >> 16) & 255,
      (BACKGROUND >> 8) & 255,
      BACKGROUND & 255,
    ]);
  };

  const graphicsCard = (): string => {
    const gl = renderer.getContext();
    const plain = String(gl.getParameter(gl.RENDERER));
    // Firefox svarar med grafikkortet direkt. Andra svarar med något allmänt och
    // lämnar bara ut kortets namn via ett tillägg.
    if (!/^(webkit|mozilla)/i.test(plain)) return plain;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : plain;
  };

  const describe = (): string => {
    const gl = renderer.getContext();
    return `${graphicsCard()}, ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}, grafik: ${mode}`;
  };

  const diagnose = (): ReportLine[] => {
    render();
    const gl = renderer.getContext();
    const drawn = drawnColors();
    const shown = shownColors();
    const rect = canvas.getBoundingClientRect();
    const style = getComputedStyle(canvas);
    const top = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    const describeElement = (element: Element | null): string =>
      element ? `${element.tagName.toLowerCase()}#${element.id}.${element.className}` : 'inget';
    return [
      ['Webbläsare', navigator.userAgent],
      ['Grafikkort', graphicsCard()],
      ['Grafikläge', mode],
      ['WebGL-inställningar', JSON.stringify(gl.getContextAttributes())],
      ['WebGL-kontext förlorad', gl.isContextLost()],
      ['WebGL-fel', gl.getError()],
      ['Ritade föremål och trianglar', `${renderer.info.render.calls} / ${renderer.info.render.triangles}`],
      ['Ritbuffert', `${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`],
      ['Fönster', `${window.innerWidth}×${window.innerHeight}, skala ${window.devicePixelRatio}`],
      ['Synlig yta', `${rect.width}×${rect.height} vid ${rect.x},${rect.y}`],
      ['Ytans stil', `display ${style.display}, visibility ${style.visibility}, opacity ${style.opacity}, position ${style.position}`],
      ['Överst mitt i fönstret', describeElement(top)],
      ['Färger (r,g,b,alfa) som WebGL ritade', drawn],
      ['Färger (r,g,b,alfa) i ytan sedd som bild', shown],
    ];
  };

  return { scene, camera, renderer, resize, render, looksBlank, describe, diagnose };
}
