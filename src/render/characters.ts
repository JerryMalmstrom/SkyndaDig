import * as THREE from 'three';
import type { Outfit } from '../sim/tasks';

export type Pose = 'stand' | 'slip' | 'sit';

export interface CharacterOptions {
  /** Färg på matchtröja och hjälm. */
  jersey: number;
  hair: number;
  /** Färg på tröjan i vardagskläder. */
  hoodie?: number;
  skin?: number;
  /** 1 = barn. Vuxna är lite större. */
  scale?: number;
}

export interface CharacterView {
  group: THREE.Group;
  setOutfit(outfit: Outfit): void;
  setPose(pose: Pose): void;
  animate(time: number, moving: boolean): void;
}

const SKIN = 0xf2c9a0;
const HOCKEY_PANTS = 0x1f2937;
const BASE_LAYER = 0x4b5563;
const TOWEL = 0xfafafa;
const JEANS = 0x1e3a8a;
const DEFAULT_HOODIE = 0x2563eb;

type Part = THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;

function part(width: number, height: number, depth: number, color: number): Part {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  return mesh;
}

/**
 * En klossig, tecknad figur. Figuren är alltid påklädd: hockeyutrustning,
 * underställ, handduk från bröstet till knäna, eller vardagskläder.
 */
export function createCharacter(options: CharacterOptions): CharacterView {
  const skin = options.skin ?? SKIN;
  const hoodie = options.hoodie ?? DEFAULT_HOODIE;

  // `group` flyttas och vrids av spelet. `body` används för poser (ligga, sitta).
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  if (options.scale) group.scale.setScalar(options.scale);

  const torso = part(0.5, 0.55, 0.3, options.jersey);
  torso.position.y = 0.875;
  const head = part(0.34, 0.34, 0.32, skin);
  head.position.y = 1.34;
  const hair = part(0.36, 0.12, 0.34, options.hair);
  hair.position.y = 1.53;
  const helmet = part(0.42, 0.3, 0.4, options.jersey);
  helmet.position.y = 1.46;
  const pads = part(0.74, 0.18, 0.36, options.jersey);
  pads.position.y = 1.1;
  const towel = part(0.56, 0.72, 0.36, TOWEL);
  towel.position.y = 0.8;
  body.add(torso, head, hair, helmet, pads, towel);

  for (const x of [-0.08, 0.08]) {
    const eye = part(0.05, 0.05, 0.02, 0x111827);
    eye.castShadow = false;
    eye.position.set(x, 1.37, 0.165);
    body.add(eye);
  }

  // Armar och ben hänger i en led (pivot) så att de kan svänga när figuren går.
  const limb = (x: number, y: number, w: number, h: number, d: number, color: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = part(w, h, d, color);
    mesh.position.y = -h / 2;
    pivot.add(mesh);
    body.add(pivot);
    return { pivot, mesh };
  };
  const legL = limb(-0.13, 0.6, 0.2, 0.6, 0.22, HOCKEY_PANTS);
  const legR = limb(0.13, 0.6, 0.2, 0.6, 0.22, HOCKEY_PANTS);
  const armL = limb(-0.33, 1.12, 0.14, 0.5, 0.16, options.jersey);
  const armR = limb(0.33, 1.12, 0.14, 0.5, 0.16, options.jersey);

  const gloves = [armL, armR].map((arm) => {
    const glove = part(0.2, 0.18, 0.22, HOCKEY_PANTS);
    glove.position.y = -0.5;
    arm.pivot.add(glove);
    return glove;
  });

  const paint = (mesh: Part, color: number): void => {
    mesh.material.color.setHex(color);
  };
  const paintLimbs = (arms: number, legs: number): void => {
    paint(armL.mesh, arms);
    paint(armR.mesh, arms);
    paint(legL.mesh, legs);
    paint(legR.mesh, legs);
  };

  let pose: Pose = 'stand';

  const setOutfit = (outfit: Outfit): void => {
    const gear = outfit === 'gear';
    helmet.visible = gear;
    pads.visible = gear;
    for (const glove of gloves) glove.visible = gear;
    hair.visible = !gear;
    towel.visible = outfit === 'towel';
    switch (outfit) {
      case 'gear':
        paint(torso, options.jersey);
        paintLimbs(options.jersey, HOCKEY_PANTS);
        break;
      case 'baseLayer':
        paint(torso, BASE_LAYER);
        paintLimbs(BASE_LAYER, BASE_LAYER);
        break;
      case 'towel':
        paint(torso, TOWEL);
        paintLimbs(skin, skin);
        break;
      case 'clothes':
        paint(torso, hoodie);
        paintLimbs(hoodie, JEANS);
        break;
    }
  };

  const setPose = (next: Pose): void => {
    if (next === pose) return;
    pose = next;
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    for (const l of [legL, legR, armL, armR]) l.pivot.rotation.x = 0;
    if (next === 'slip') {
      // Ligger på rygg med ansiktet uppåt.
      body.rotation.x = -Math.PI / 2;
      body.position.set(0, 0.2, 0.7);
    }
    if (next === 'sit') {
      legL.pivot.rotation.x = -Math.PI / 2;
      legR.pivot.rotation.x = -Math.PI / 2;
      body.position.y = -0.12;
    }
  };

  const animate = (time: number, moving: boolean): void => {
    if (pose !== 'stand') return;
    const swing = moving ? Math.sin(time * 11) * 0.7 : 0;
    legL.pivot.rotation.x = swing;
    legR.pivot.rotation.x = -swing;
    armL.pivot.rotation.x = -swing * 0.8;
    armR.pivot.rotation.x = swing * 0.8;
  };

  setOutfit('gear');
  return { group, setOutfit, setPose, animate };
}
