import * as THREE from 'three';
import type { Vec2 } from '../sim/types';
import { ball, part, roundedBox, tube } from './shapes';

/**
 * Platt färg utan ljussättning. Genomskinliga material skriver inte till djupbufferten:
 * annars släcker de varandra, så att t.ex. en pöl försvinner under förälderns synfält.
 */
function basic(color: number, opacity = 1): THREE.MeshBasicMaterial {
  const transparent = opacity < 1;
  return new THREE.MeshBasicMaterial({ color, transparent, opacity, depthWrite: !transparent });
}

// Ritordning för det genomskinliga på golvet: pölarna först, synfältet ovanpå.
const PUDDLE_ORDER = 1;
const VISION_ORDER = 2;

/** Rund burk eller tunna som står på golvet. */
function barrel(radius: number, height: number, color: number): THREE.Group {
  const group = new THREE.Group();
  const body = part(tube(radius, radius * 0.9, height), color, 'tunna');
  body.position.y = height / 2;
  body.receiveShadow = true;
  const rim = part(tube(radius * 1.06, radius * 1.06, 0.05), 0x374151, 'kant');
  rim.position.y = height;
  group.add(body, rim);
  return group;
}

/** Låda med mjuka kanter som står på golvet. */
function crate(width: number, height: number, depth: number, color: number): THREE.Mesh {
  const mesh = part(roundedBox(width, height, depth, 0.04), color, 'låda');
  mesh.position.y = height / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/** Namnet på leden som trunkens lock svänger kring. */
export const TRUNK_LID = 'trunklock';

/** Hockeytrunk: stor väska på golvet med ett lock som går att öppna. */
export function createTrunk(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = part(roundedBox(0.95, 0.4, 0.45, 0.07), color, 'trunk');
  body.position.y = 0.2;
  body.receiveShadow = true;
  // Locket är gångjärnat i bakkanten (mot väggen) och öppnas uppåt.
  const hinge = new THREE.Group();
  hinge.name = TRUNK_LID;
  hinge.position.set(0, 0.4, -0.225);
  const lid = part(roundedBox(0.97, 0.07, 0.47, 0.03), 0x111827, 'lock');
  lid.position.set(0, 0.03, 0.225);
  hinge.add(lid);
  for (const x of [-0.3, 0.3]) {
    const handle = part(roundedBox(0.16, 0.03, 0.04, 0.012), 0xe5e7eb, 'handtag');
    handle.position.set(x, 0.24, 0.235);
    group.add(handle);
  }
  group.add(body, hinge);
  return group;
}

/** Öppnar trunkens lock: 0 = stängt, 1 = helt öppet. */
export function openTrunk(trunk: THREE.Object3D, amount: number): void {
  const hinge = trunk.getObjectByName(TRUNK_LID);
  if (hinge) hinge.rotation.x = -1.9 * Math.min(1, Math.max(0, amount));
}

/** Liten sportväska. */
export function createBag(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = part(roundedBox(0.6, 0.32, 0.34, 0.1), color, 'väska');
  body.position.y = 0.16;
  body.receiveShadow = true;
  const strap = part(roundedBox(0.5, 0.04, 0.08, 0.015), 0x111827, 'rem');
  strap.position.y = 0.34;
  const zipper = part(roundedBox(0.44, 0.012, 0.02, 0.005), 0xfef3c7, 'dragkedja');
  zipper.position.set(0, 0.3, 0.12);
  group.add(body, strap, zipper);
  return group;
}

/** Hockeyklubba som står lutad mot väggen. */
export function createStick(): THREE.Group {
  const group = new THREE.Group();
  const shaft = part(roundedBox(0.05, 1.5, 0.05, 0.02), 0xfbbf24, 'skaft');
  shaft.position.y = 0.75;
  const blade = part(roundedBox(0.32, 0.08, 0.05, 0.02), 0x111827, 'blad');
  blade.position.set(0.14, 0.04, 0);
  const tape = part(roundedBox(0.056, 0.2, 0.056, 0.02), 0xf8fafc, 'tejp');
  tape.position.y = 1.38;
  group.add(shaft, blade, tape);
  group.rotation.x = -0.18;
  return group;
}

// Alla pölar delar geometri och material, så att inget behöver städas mellan rundorna.
const PUDDLE_GEOMETRY = new THREE.CircleGeometry(1, 24);
const PUDDLE_MATERIAL = basic(0x38bdf8, 0.55);

export function createPuddle(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(PUDDLE_GEOMETRY, PUDDLE_MATERIAL);
  mesh.name = 'pöl';
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.setScalar(radius);
  mesh.position.y = 0.012;
  mesh.renderOrder = PUDDLE_ORDER;
  return mesh;
}

/** Studsande pil som pekar ner på nästa plats. */
export function createArrow(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pil';
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), basic(0xfacc15));
  head.rotation.x = Math.PI;
  head.position.y = 0.25;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.16), basic(0xfacc15));
  shaft.position.y = 0.7;
  group.add(head, shaft);
  return group;
}

/** Utropstecken som visas vid dörren när det knackar. */
export function createExclamation(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'utropstecken';
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), basic(0xef4444));
  bar.position.y = 0.5;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), basic(0xef4444));
  dot.position.y = 0.05;
  group.add(bar, dot);
  return group;
}

/**
 * Förälderns synfält på golvet: en tårtbit som pekar in i rummet (+x) och en rund
 * närzon med radien `closeRange` där föräldern ser en oavsett riktning.
 * Allt är en enda yta, så att kilen och närzonen inte blir dubbelt så starka där de möts.
 * @param behind Hur långt bakom föräldern golvet räcker. Närzonen kapas där, så att den
 *   inte sticker ut genom väggen.
 */
export function createVisionCone(
  range: number,
  halfAngle: number,
  closeRange: number,
  behind = closeRange,
): THREE.Mesh {
  // Vinkeln (räknat från +x) där närzonens cirkel möter väggen bakom föräldern.
  const cut = behind < closeRange ? Math.acos(-behind / closeRange) : Math.PI;
  const outline = new THREE.Shape();
  outline.moveTo(closeRange * Math.cos(halfAngle), -closeRange * Math.sin(halfAngle));
  outline.lineTo(range * Math.cos(halfAngle), -range * Math.sin(halfAngle));
  outline.absarc(0, 0, range, -halfAngle, halfAngle, false);
  outline.lineTo(closeRange * Math.cos(halfAngle), closeRange * Math.sin(halfAngle));
  outline.absarc(0, 0, closeRange, halfAngle, cut, false);
  outline.lineTo(closeRange * Math.cos(cut), -closeRange * Math.sin(cut));
  outline.absarc(0, 0, closeRange, -cut, -halfAngle, false);
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline, 32), basic(0xfde047, 0.22));
  mesh.name = 'synfält';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.renderOrder = VISION_ORDER;
  return mesh;
}

/** Den borttappade strumpan. Bara tån sticker fram. Klarröd, så att den syns mot golvet. */
export function createSock(): THREE.Mesh {
  const mesh = part(roundedBox(0.16, 0.09, 0.3, 0.04), 0xef4444, 'strumpa');
  mesh.position.y = 0.045;
  return mesh;
}

export interface HidingDecor {
  /** Var föremålet står. */
  prop: Vec2;
  /** Var strumptån sticker fram om strumpan ligger här. */
  sock: Vec2;
  build(): THREE.Object3D;
}

/**
 * Ett föremål per gömställe, i samma ordning som HIDING_SPOTS i sim/layout.ts.
 * Kameran tittar snett uppifrån från söder. Därför står föremålen ute på golvet, inte
 * under bänkarna, och strumptån sticker fram på en sida som syns från kameran: åt söder
 * eller åt sidan, aldrig bakom föremålet eller intill södra bänken.
 */
export const HIDING_DECOR: readonly HidingDecor[] = [
  {
    prop: { x: -4.6, z: 3.65 },
    sock: { x: -4.62, z: 3.85 },
    build: () => {
      return crate(0.5, 0.25, 0.3, 0x9ca3af);
    },
  },
  {
    prop: { x: -4.5, z: -4.15 },
    sock: { x: -3.85, z: -4.1 },
    build: () => createTrunk(0xdc2626),
  },
  {
    prop: { x: 3.5, z: 4.55 },
    sock: { x: 3.5, z: 4.84 },
    build: () => barrel(0.28, 0.7, 0x6b7280),
  },
  {
    prop: { x: 3.3, z: -4.2 },
    sock: { x: 3.3, z: -3.98 },
    build: () => {
      return crate(0.5, 0.25, 0.3, 0x92400e);
    },
  },
  {
    prop: { x: 4.8, z: 4.72 },
    sock: { x: 5.2, z: 4.62 },
    build: () => {
      // Schampoflaska med kork.
      const bottle = barrel(0.2, 0.35, 0x2563eb);
      const cap = part(ball(0.09), 0xf8fafc, 'kork');
      cap.position.y = 0.42;
      bottle.add(cap);
      return bottle;
    },
  },
  {
    prop: { x: -6.55, z: -4.6 },
    sock: { x: -6.1, z: -4.3 },
    build: () => {
      return crate(0.6, 0.5, 0.5, 0x65a30d);
    },
  },
];
