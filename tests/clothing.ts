import * as THREE from 'three';
import { SKIN } from '../src/render/characters';

// Hjälp för testerna som vaktar att figurerna aldrig visas nakna. Allt här utgår från det som
// faktiskt ritas: synliga meshar, deras färg och var de ligger. Inga interna flaggor.

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** Så nära hudfärgen (avstånd i RGB, 0–255 per kanal) räknas en färg som hud. */
const SKIN_TOLERANCE = 40;
const EPSILON = 1e-6;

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

/** Alla meshar med ett visst namn under `root`. */
function named(root: THREE.Object3D, name: string): Part[] {
  const found: Part[] = [];
  root.traverse((object) => {
    if (object.name === name && object instanceof THREE.Mesh) found.push(object as Part);
  });
  return found;
}

function localBox(mesh: Part): THREE.Box3 {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone();
}

/** Räknar om punkter från `from`s egna koordinater till `to`s. Världsmatriserna ska vara färska. */
function between(from: THREE.Object3D, to: THREE.Object3D): THREE.Matrix4 {
  return to.matrixWorld.clone().invert().multiply(from.matrixWorld);
}

/** Sant om hela `mesh` ligger innanför `cover`. */
function isInside(mesh: Part, cover: Part): boolean {
  const box = localBox(mesh);
  const room = localBox(cover).expandByScalar(EPSILON);
  const toCover = between(mesh, cover);
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        if (!room.containsPoint(new THREE.Vector3(x, y, z).applyMatrix4(toCover))) return false;
      }
    }
  }
  return true;
}

/**
 * Sant om handduken täcker benet ned till knät: knät (benets mitt) ligger innanför handduken,
 * och ingen del av benet sticker ut genom handduken ovanför dess nederkant. Benet får alltså
 * bara komma ut nedåt, genom öppningen, och först i knähöjd.
 */
function coversThigh(leg: Part, towel: Part): boolean {
  const box = localBox(leg);
  const cloth = localBox(towel);
  const room = cloth.clone().expandByScalar(EPSILON);
  const toTowel = between(leg, towel);

  const knee = box.getCenter(new THREE.Vector3()).applyMatrix4(toTowel);
  if (!room.containsPoint(knee)) return false;

  // Gå igenom benet som ett tätt rutnät av punkter.
  const steps = { x: 6, y: 40, z: 6 };
  const point = new THREE.Vector3();
  for (let i = 0; i <= steps.x; i++) {
    for (let j = 0; j <= steps.y; j++) {
      for (let k = 0; k <= steps.z; k++) {
        point
          .set(
            THREE.MathUtils.lerp(box.min.x, box.max.x, i / steps.x),
            THREE.MathUtils.lerp(box.min.y, box.max.y, j / steps.y),
            THREE.MathUtils.lerp(box.min.z, box.max.z, k / steps.z),
          )
          .applyMatrix4(toTowel);
        const aboveHem = point.y >= cloth.min.y;
        if (aboveHem && !room.containsPoint(point)) return false;
      }
    }
  }
  return true;
}

/**
 * De delar av figuren som syns nakna: en hudfärgad bål som inte ligger helt innanför en synlig
 * handduk, eller ett hudfärgat lår som sticker ut ur den. En tom lista betyder att figuren är
 * påklädd. En figur som inte ritas alls är inte heller naken.
 *
 * @param figure Figurens grupp, eller något ovanför den (t.ex. hela scenen).
 */
export function nakedParts(figure: THREE.Object3D): string[] {
  figure.updateMatrixWorld(true);
  const naked: string[] = [];

  const torsos = named(figure, 'bål');
  if (torsos.length === 0) throw new Error('hittar ingen bål att granska');

  for (const torso of torsos) {
    // Varje figur granskas för sig: bål → kropp → figurens grupp.
    const root = torso.parent?.parent;
    if (!root) throw new Error('bålen sitter inte i en figur');
    const legs = named(root, 'ben');
    const heads = named(root, 'huvud');
    if (legs.length !== 2) throw new Error(`figuren har ${legs.length} ben, väntade 2`);
    if (heads.length !== 1) throw new Error('figuren saknar huvud');

    // Hud är både kodens hudfärg och den färg som just den här figurens huvud har.
    const skins = [SKIN, colorOf(heads[0])];
    const isSkin = (mesh: Part): boolean =>
      skins.some((skin) => colorDistance(colorOf(mesh), skin) < SKIN_TOLERANCE);
    // En handduk räknas bara om den syns och inte själv är hudfärgad.
    const towels = named(root, 'handduk').filter((towel) => isDrawn(towel) && !isSkin(towel));

    if (isDrawn(torso) && isSkin(torso) && !towels.some((towel) => isInside(torso, towel))) {
      naked.push('bål');
    }
    for (const leg of legs) {
      if (isDrawn(leg) && isSkin(leg) && !towels.some((towel) => coversThigh(leg, towel))) {
        naked.push('lår');
      }
    }
  }
  return naked;
}

/** Sant om delen är hudfärgad (eller så nära att den ser ut som hud). */
export function isSkinColored(mesh: THREE.Object3D): boolean {
  if (!(mesh instanceof THREE.Mesh)) throw new Error('delen är ingen mesh');
  return colorDistance(colorOf(mesh as Part), SKIN) < SKIN_TOLERANCE;
}
