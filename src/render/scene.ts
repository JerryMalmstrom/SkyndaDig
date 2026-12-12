import * as THREE from 'three';

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  resize(): void;
  render(): void;
}

const FOV = 30;
/** Punkten i rummet som kameran tittar på. */
const TARGET = new THREE.Vector3(0, 0.6, 0);
/** Riktning från målet upp mot kameran: snett ovanifrån, från sydsidan. */
const VIEW_DIRECTION = new THREE.Vector3(0, 1, 0.72).normalize();
/** Halva bredden och det synliga djupet som alltid ska rymmas i bild. */
const FIT_HALF_WIDTH = 8.6;
const FIT_HALF_DEPTH = 5.9;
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

/** Avstånd som krävs för att hela rummet ska synas vid ett visst bildformat. */
export function cameraDistance(aspect: number): number {
  const halfV = THREE.MathUtils.degToRad(FOV / 2);
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  return Math.max(FIT_HALF_WIDTH / Math.tan(halfH), FIT_HALF_DEPTH / Math.tan(halfV));
}

export function createScene(canvas: HTMLCanvasElement): SceneContext {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1e293b);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-4, 12, 6);
  sun.castShadow = true;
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
    camera.aspect = width / height;
    const distance = cameraDistance(camera.aspect);
    camera.position.copy(TARGET).addScaledVector(VIEW_DIRECTION, distance);
    camera.lookAt(TARGET);
    // I smala fönster backar kameran långt. Låt siktdjupet följa med så att rummet inte klipps.
    camera.far = distance + FAR_MARGIN;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  return { scene, camera, renderer, resize, render: () => renderer.render(scene, camera) };
}
