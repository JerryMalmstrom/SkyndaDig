import * as THREE from 'three';
import { SKIN, TOWEL } from '../src/render/outfits';

// Hjälp för testerna som vaktar att figurerna aldrig visas nakna. Allt här utgår från det som
// faktiskt ritas: synliga delar, deras färg och var de ligger. Inga interna flaggor utöver
// zonmärkningen (`userData.zone`), som själv kontrolleras av `coreParts`.

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** Så nära en färg (avstånd i RGB, 0–255 per kanal) räknas en annan färg som samma. */
const COLOR_TOLERANCE = 40;
/** Så långt utanför handduken en punkt får ligga (meter). Rundade former är inte exakta. */
const TOWEL_TOLERANCE = 0.012;

/** Delar som måste finnas i kärnan på varje figur, och hur många av varje. */
const CORE_NAMES: Readonly<Record<string, number>> = { bål: 1, höfter: 1, lår: 2 };

/** Sant om objektet ritas: det självt och alla dess föräldrar är synliga. */
export function isDrawn(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

const colorOf = (mesh: Part): number => mesh.material.color.getHex();

function colorDistance(a: number, b: number): number {
  const channel = (hex: number, shift: number): number => (hex >> shift) & 0xff;
  return Math.hypot(
    channel(a, 16) - channel(b, 16),
    channel(a, 8) - channel(b, 8),
    channel(a, 0) - channel(b, 0),
  );
}

const looksLike = (mesh: Part, color: number): boolean =>
  colorDistance(colorOf(mesh), color) < COLOR_TOLERANCE;

/** Alla meshar med ett visst namn under `root`. */
export function named(root: THREE.Object3D, name: string): Part[] {
  const found: Part[] = [];
  root.traverse((object) => {
    if (object.name === name && object instanceof THREE.Mesh) found.push(object as Part);
  });
  return found;
}

/** Figurerna under `root`: gruppen ovanför varje kropp. */
export function figuresIn(root: THREE.Object3D): THREE.Object3D[] {
  const figures: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (object.name === 'kropp' && object.parent) figures.push(object.parent);
  });
  return figures;
}

/**
 * Figurens kärna: bål, höfter och lår. Kastar fel om någon del saknas eller inte är märkt
 * som kärna, så att en omdöpt eller felmärkt del inte smiter förbi granskningen.
 */
export function coreParts(figure: THREE.Object3D): Part[] {
  const core: Part[] = [];
  for (const [name, count] of Object.entries(CORE_NAMES)) {
    const parts = named(figure, name);
    if (parts.length !== count) {
      throw new Error(`figuren har ${parts.length} delar som heter ${name}, väntade ${count}`);
    }
    for (const mesh of parts) {
      if (mesh.userData.zone !== 'core') throw new Error(`${name} är inte märkt som kärna`);
      core.push(mesh);
    }
  }
  return core;
}

/** Sant om punkten (i handdukens egna koordinater) ligger innanför handdukens form. */
function insideTowel(point: THREE.Vector3, towel: Part): boolean {
  const shape = (towel.geometry as THREE.CylinderGeometry).parameters;
  const half = shape.height / 2;
  if (point.y < -half - TOWEL_TOLERANCE || point.y > half + TOWEL_TOLERANCE) return false;
  // Radien ändras rakt mellan nederkant och överkant.
  const t = THREE.MathUtils.clamp((point.y + half) / shape.height, 0, 1);
  const radius = THREE.MathUtils.lerp(shape.radiusBottom, shape.radiusTop, t);
  // Handduken är hoptryckt på djupet (scale.z). Toleransen räknas i världens mått.
  const scale = towel.getWorldScale(new THREE.Vector3());
  const outside = Math.hypot(point.x, point.z) - radius;
  return outside * Math.min(scale.x, scale.z) <= TOWEL_TOLERANCE;
}

/** Sant om varje hörnpunkt i `mesh` ligger innanför handduken. */
function isUnderTowel(mesh: Part, towel: Part): boolean {
  const toTowel = towel.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const position = mesh.geometry.getAttribute('position');
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(toTowel);
    if (!insideTowel(point, towel)) return false;
  }
  return true;
}

/**
 * Det som är fel med klädseln hos figurerna under `root`. En tom lista betyder att alla är
 * påklädda. Reglerna, för varje figur som ritas:
 *  1. Kärnan (bål, höfter, lår) har aldrig hudfärg.
 *  2. Syns en handduk ligger hela kärnan innanför den.
 *  3. Kärna i handdukens färg utan synlig handduk godtas inte: då saknas handduken.
 * En figur som inte ritas alls har inget att anmärka på.
 *
 * @param root Figurens grupp, eller något ovanför den (t.ex. hela scenen).
 */
export function nakedParts(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const problems: string[] = [];
  const figures = figuresIn(root);
  if (figures.length === 0) throw new Error('hittar ingen figur att granska');

  for (const figure of figures) {
    const heads = named(figure, 'huvud');
    if (heads.length !== 1) throw new Error('figuren saknar huvud');
    // Hud är både kodens hudfärg och den färg som just den här figurens huvud har.
    const skins = [SKIN, colorOf(heads[0])];
    const towels = named(figure, 'handduk').filter(isDrawn);

    for (const mesh of coreParts(figure)) {
      if (!isDrawn(mesh)) continue;
      if (skins.some((skin) => looksLike(mesh, skin))) {
        problems.push(`${mesh.name} är hudfärgad`);
        continue;
      }
      if (towels.length > 0) {
        if (!towels.some((towel) => isUnderTowel(mesh, towel))) {
          problems.push(`${mesh.name} sticker ut ur handduken`);
        }
      } else if (looksLike(mesh, TOWEL)) {
        problems.push(`${mesh.name} är handduksvit men handduken syns inte`);
      }
    }
  }
  return problems;
}

/** Sant om delen är hudfärgad (eller så nära att den ser ut som hud). */
export function isSkinColored(mesh: THREE.Object3D): boolean {
  if (!(mesh instanceof THREE.Mesh)) throw new Error('delen är ingen mesh');
  return looksLike(mesh as Part, SKIN);
}
