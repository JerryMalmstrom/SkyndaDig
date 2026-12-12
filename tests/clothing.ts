import * as THREE from 'three';
import {
  BASE_LAYER,
  HOCKEY_PANTS,
  JEANS,
  SKIN,
  TOWEL,
  type Palette,
} from '../src/render/outfits';

// Hjälp för testerna som vaktar att figurerna aldrig visas nakna. Allt här utgår från det som
// faktiskt ritas: synliga delar, deras färg, material och var de ligger. Granskningen arbetar
// med tillåtlistor: det som inte uttryckligen får vara hud, eller får vara kärnans färg, är
// ett fel. Det enda som läses utöver det ritade är zonmärkningen (`userData.zone`), som själv
// kontrolleras av `coreParts`, och figurens palett (`userData.palette`), som måste finnas.

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** Så nära en färg (avstånd i RGB, 0–255 per kanal) räknas en annan färg som samma. */
const COLOR_TOLERANCE = 40;
/**
 * En färg ser också ut som hud om den ligger nära en hudfärg i nyans (grader) och ljushet
 * (0–1) och inte är nästan grå. Ljusbrunt (0xd9a87c) ska räknas som hud; blont hår (16° från
 * hudens nyans) och den gula huvtröjan (0,29 mörkare) ska inte göra det.
 */
const SKIN_HUE_TOLERANCE = 12;
const SKIN_LIGHTNESS_TOLERANCE = 0.2;
const SKIN_MIN_SATURATION = 0.2;
/** Så långt utanför handduken en punkt får ligga (meter). Rundade former är inte exakta. */
const TOWEL_TOLERANCE = 0.012;

/** Delar som måste finnas i kärnan på varje figur, och hur många av varje. */
const CORE_NAMES: Readonly<Record<string, number>> = { bål: 1, höfter: 1, lår: 2 };

/**
 * De enda delar som får se ut som hud, och hur många det finns av varje på en figur. Allt
 * annat hudfärgat som ritas på figuren är ett fel.
 */
const SKIN_NAMES: Readonly<Record<string, number>> = {
  huvud: 1,
  hals: 1,
  överarm: 2,
  underarm: 2,
  hand: 2,
  underben: 2,
  fot: 2,
};

/** De färger kärnan får ha på en figur med den här paletten: en för varje plagg som täcker den. */
export function coreColors(palette: Palette): number[] {
  return [palette.jersey, HOCKEY_PANTS, BASE_LAYER, TOWEL, palette.hoodie, JEANS];
}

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

interface Hsl {
  /** Nyans i grader, 0–360. */
  h: number;
  s: number;
  l: number;
}

function hslOf(hex: number): Hsl {
  const r = ((hex >> 16) & 0xff) / 255;
  const g = ((hex >> 8) & 0xff) / 255;
  const b = (hex & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d + 6) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

/**
 * Sant om färgen ser ut som någon av hudfärgerna i `skins`: antingen nästan samma färg, eller
 * nära i nyans och ljushet.
 */
export function looksLikeSkin(color: number, skins: readonly number[]): boolean {
  const c = hslOf(color);
  return skins.some((skin) => {
    if (colorDistance(color, skin) < COLOR_TOLERANCE) return true;
    if (c.s < SKIN_MIN_SATURATION) return false;
    const k = hslOf(skin);
    const hue = Math.abs(c.h - k.h);
    return (
      Math.min(hue, 360 - hue) <= SKIN_HUE_TOLERANCE &&
      Math.abs(c.l - k.l) <= SKIN_LIGHTNESS_TOLERANCE
    );
  });
}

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

/** Alla meshar som ritas under `root`. */
function drawnMeshes(root: THREE.Object3D): Part[] {
  const drawn: Part[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && isDrawn(object)) drawn.push(object as Part);
  });
  return drawn;
}

/** Figurens palett, som `createCharacter` märker rotgruppen med. Utan den går inget att granska. */
function paletteOf(figure: THREE.Object3D): Palette {
  const palette = figure.userData.palette as Partial<Palette> | undefined;
  if (
    !palette ||
    typeof palette.jersey !== 'number' ||
    typeof palette.hoodie !== 'number' ||
    typeof palette.skin !== 'number'
  ) {
    throw new Error('figuren saknar palett (userData.palette)');
  }
  return palette as Palette;
}

/**
 * Det som gör att en handduk inte duger som handduk. Tom lista betyder att den täcker: den
 * har handdukens färg, ser inte ut som hud och är helt ogenomskinlig.
 */
function towelFaults(towel: Part, skins: readonly number[]): string[] {
  const faults: string[] = [];
  const material = towel.material;
  if (!material.visible) faults.push('handduken ritas inte');
  if (material.transparent !== false || material.opacity !== 1) {
    faults.push('handduken är genomskinlig');
  }
  if (looksLikeSkin(colorOf(towel), skins)) faults.push('handduken är hudfärgad');
  else if (colorOf(towel) !== TOWEL) faults.push('handduken har inte handdukens färg');
  return faults;
}

/**
 * Det som är fel med klädseln hos figurerna under `root`. En tom lista betyder att alla är
 * påklädda. Reglerna, för varje figur som ritas:
 *  1. Bara huvud, hals, armar, händer, underben och fötter får se ut som hud. Varje annan
 *     del som ritas på figuren och ser ut som hud är ett fel, vad den än heter.
 *  2. Kärnan (bål, höfter, lår) har en färg som något plagg har: matchtröja, hockeybyxor,
 *     underställ, handduk, huvtröja eller jeans, i figurens egen palett.
 *  3. En handduk räknas bara om den ritas, har handdukens färg och är ogenomskinlig.
 *  4. Bär figuren en handduk ligger hela kärnan innanför den.
 *  5. Kärna i handdukens färg utan en handduk som räknas godtas inte: då saknas handduken.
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
    const palette = paletteOf(figure);
    const heads = named(figure, 'huvud');
    if (heads.length !== 1) throw new Error('figuren saknar huvud');
    // Hud är kodens hudfärg, palettens och den färg som just den här figurens huvud har.
    const skins = [SKIN, palette.skin, colorOf(heads[0])];
    const allowed = coreColors(palette);
    const core = coreParts(figure);

    // Regel 1: hud bara där hud får finnas.
    for (const mesh of drawnMeshes(figure)) {
      if (!mesh.material.color || !looksLikeSkin(colorOf(mesh), skins)) continue;
      const limit = SKIN_NAMES[mesh.name];
      if (limit === undefined) {
        problems.push(`${mesh.name || 'namnlös del'} är hudfärgad`);
        continue;
      }
      // Ett tillåtet namn räcker inte: en extra del som kallas "hand" är också ett fel.
      const count = named(figure, mesh.name).length;
      if (count > limit) {
        const problem = `figuren har ${count} delar som heter ${mesh.name}, högst ${limit} får vara hud`;
        if (!problems.includes(problem)) problems.push(problem);
      }
    }

    // Regel 3: handdukar som ritas men inte täcker räknas inte, och anmärks.
    const towels: Part[] = [];
    for (const towel of named(figure, 'handduk').filter(isDrawn)) {
      const faults = towelFaults(towel, skins);
      if (faults.length === 0) towels.push(towel);
      for (const fault of faults) if (!problems.includes(fault)) problems.push(fault);
    }

    for (const mesh of core) {
      if (!isDrawn(mesh)) continue;
      // Hudfärgad kärna är redan anmärkt av regel 1.
      if (looksLikeSkin(colorOf(mesh), skins)) continue;
      if (!allowed.includes(colorOf(mesh))) {
        problems.push(`${mesh.name} har en färg som inget plagg har`);
        continue;
      }
      if (towels.length > 0) {
        if (!towels.some((towel) => isUnderTowel(mesh, towel))) {
          problems.push(`${mesh.name} sticker ut ur handduken`);
        }
      } else if (colorOf(mesh) === TOWEL) {
        problems.push(`${mesh.name} är handduksvit men handduken syns inte`);
      }
    }
  }
  return problems;
}

/** Sant om delen är hudfärgad (eller så nära att den ser ut som hud). */
export function isSkinColored(mesh: THREE.Object3D): boolean {
  if (!(mesh instanceof THREE.Mesh)) throw new Error('delen är ingen mesh');
  return looksLikeSkin(colorOf(mesh as Part), [SKIN]);
}
