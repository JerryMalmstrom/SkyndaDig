import * as THREE from 'three';
import type { Vec2 } from '../sim/types';
import { box } from './room';

function basic(color: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
}

function cylinder(radius: number, height: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 16),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.y = height / 2;
  mesh.castShadow = true;
  return mesh;
}

/** Hockeytrunk: stor väska på golvet. */
export function createTrunk(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.95, 0.4, 0.45, color);
  body.position.y = 0.2;
  const lid = box(0.97, 0.06, 0.47, 0x111827);
  lid.position.y = 0.42;
  group.add(body, lid);
  return group;
}

/** Liten sportväska. */
export function createBag(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.6, 0.32, 0.34, color);
  body.position.y = 0.16;
  const strap = box(0.5, 0.04, 0.08, 0x111827);
  strap.position.y = 0.34;
  group.add(body, strap);
  return group;
}

/** Hockeyklubba som står lutad mot väggen. */
export function createStick(): THREE.Group {
  const group = new THREE.Group();
  const shaft = box(0.05, 1.5, 0.05, 0xfbbf24);
  shaft.position.y = 0.75;
  const blade = box(0.32, 0.08, 0.05, 0x111827);
  blade.position.set(0.14, 0.04, 0);
  group.add(shaft, blade);
  group.rotation.x = -0.18;
  return group;
}

export function createPuddle(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), basic(0x38bdf8, 0.55));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

/** Studsande pil som pekar ner på nästa plats. */
export function createArrow(): THREE.Group {
  const group = new THREE.Group();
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
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), basic(0xef4444));
  bar.position.y = 0.5;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), basic(0xef4444));
  dot.position.y = 0.05;
  group.add(bar, dot);
  return group;
}

/** Förälderns synfält: en tårtbit på golvet som pekar in i rummet (+x). */
export function createVisionCone(range: number, halfAngle: number): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(range, 32, -halfAngle, halfAngle * 2);
  const mesh = new THREE.Mesh(geometry, basic(0xfde047, 0.22));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

/** Den borttappade strumpan. Bara tån sticker fram. */
export function createSock(): THREE.Mesh {
  const mesh = box(0.16, 0.08, 0.3, 0xffffff);
  mesh.position.y = 0.04;
  return mesh;
}

export interface HidingDecor {
  /** Var föremålet står. */
  prop: Vec2;
  /** Var strumptån sticker fram om strumpan ligger här. */
  sock: Vec2;
  build(): THREE.Object3D;
}

/** Ett föremål per gömställe, i samma ordning som HIDING_SPOTS i sim/layout.ts. */
export const HIDING_DECOR: readonly HidingDecor[] = [
  {
    prop: { x: -4, z: 4.7 },
    sock: { x: -3.6, z: 4.32 },
    build: () => {
      const shoebox = box(0.5, 0.25, 0.3, 0x9ca3af);
      shoebox.position.y = 0.125;
      return shoebox;
    },
  },
  {
    prop: { x: -4.5, z: -4.15 },
    sock: { x: -3.85, z: -4.1 },
    build: () => createTrunk(0xdc2626),
  },
  {
    prop: { x: 3.5, z: 4.55 },
    sock: { x: 3.12, z: 4.4 },
    build: () => cylinder(0.28, 0.7, 0x6b7280),
  },
  {
    prop: { x: 2.7, z: -4.7 },
    sock: { x: 2.35, z: -4.32 },
    build: () => {
      const crate = box(0.5, 0.25, 0.3, 0x92400e);
      crate.position.y = 0.125;
      return crate;
    },
  },
  {
    prop: { x: 4.8, z: 4.72 },
    sock: { x: 5.2, z: 4.62 },
    build: () => cylinder(0.22, 0.35, 0x2563eb),
  },
  {
    prop: { x: -6.55, z: -4.6 },
    sock: { x: -6.15, z: -4.5 },
    build: () => {
      const crate = box(0.6, 0.5, 0.5, 0x65a30d);
      crate.position.y = 0.25;
      return crate;
    },
  },
];
