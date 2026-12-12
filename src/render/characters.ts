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
  /** `amount` gäller halkposen: 0 = står upp, 1 = ligger på rygg. */
  setPose(pose: Pose, amount?: number): void;
  animate(time: number, moving: boolean): void;
}

/** Hudfärgen. Bara huvud, armar och ben nedanför knäna får ha den (se testerna om klädsel). */
export const SKIN = 0xf2c9a0;
const HOCKEY_PANTS = 0x1f2937;
const BASE_LAYER = 0x4b5563;
const TOWEL = 0xfafafa;
const JEANS = 0x1e3a8a;
const DEFAULT_HOODIE = 0x2563eb;

/** Hur långt benen svänger i varje steg, i radianer. */
const STRIDE = 0.7;
/**
 * I handduk tar figuren korta steg. Då håller sig låren innanför handduken ända ned
 * till knäna, i stället för att sticka ut genom den.
 */
const TOWEL_STRIDE = 0.2;

/** Så lång tid tar det att ramla omkull och att resa sig igen vid en halkning. */
const SLIP_TRANSITION = 0.2;

/**
 * Hur långt nedtippad figuren är under en halkning: 0 = står upp, 1 = ligger på rygg.
 * Figuren tippar ned i början av halkningen och reser sig lagom till att den är över.
 * @param stunLeft Sekunder som är kvar av halkningen.
 * @param total Hur länge hela halkningen varar.
 */
export function slipAmount(stunLeft: number, total: number): number {
  const falling = (total - stunLeft) / SLIP_TRANSITION;
  const rising = stunLeft / SLIP_TRANSITION;
  const t = Math.min(1, Math.max(0, Math.min(falling, rising)));
  // Mjuk start och mjukt stopp.
  return t * t * (3 - 2 * t);
}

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
  torso.name = 'bål';
  torso.position.y = 0.875;
  const head = part(0.34, 0.34, 0.32, skin);
  head.name = 'huvud';
  head.position.y = 1.34;
  const hair = part(0.36, 0.12, 0.34, options.hair);
  hair.position.y = 1.53;
  // Hjälmen: en kupa ovanför ögonen och ett skydd runt öron och nacke. Ingen del sticker
  // fram framför ansiktet, så ögonen syns även snett uppifrån.
  const helmet = new THREE.Group();
  helmet.name = 'hjälm';
  const dome = part(0.42, 0.2, 0.4, options.jersey);
  dome.position.set(0, 1.51, -0.03);
  const earGuard = part(0.42, 0.16, 0.26, options.jersey);
  earGuard.position.set(0, 1.33, -0.1);
  helmet.add(dome, earGuard);
  const pads = part(0.74, 0.18, 0.36, options.jersey);
  pads.position.y = 1.1;
  // Handduken räcker från bröstet (bålens överkant, y 1,15) ned till knäna (y 0,3).
  const towel = part(0.56, 0.86, 0.36, TOWEL);
  towel.name = 'handduk';
  towel.position.y = 0.73;
  body.add(torso, head, hair, helmet, pads, towel);

  for (const x of [-0.08, 0.08]) {
    const eye = part(0.05, 0.05, 0.02, 0x111827);
    eye.name = x < 0 ? 'vänster öga' : 'höger öga';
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
  legL.mesh.name = 'ben';
  legR.mesh.name = 'ben';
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
  let slip = 0;
  let stride = STRIDE;
  let outfit: Outfit = 'gear';

  const applyPose = (): void => {
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    for (const l of [legL, legR, armL, armR]) l.pivot.rotation.x = 0;
    if (pose === 'slip') {
      // Tippar bakåt och hamnar på rygg med ansiktet uppåt.
      body.rotation.x = (-Math.PI / 2) * slip;
      body.position.set(0, 0.2 * slip, 0.7 * slip);
    }
    // I handduk sitter figuren aldrig. Sittposen svänger fram låren, och då skulle de sticka
    // ut bara framför handduken. Figuren står i stället, med låren kvar innanför den.
    if (pose === 'sit' && outfit !== 'towel') {
      legL.pivot.rotation.x = -Math.PI / 2;
      legR.pivot.rotation.x = -Math.PI / 2;
      body.position.y = -0.12;
    }
  };

  const setOutfit = (next: Outfit): void => {
    outfit = next;
    const gear = outfit === 'gear';
    helmet.visible = gear;
    pads.visible = gear;
    for (const glove of gloves) glove.visible = gear;
    hair.visible = !gear;
    towel.visible = outfit === 'towel';
    stride = outfit === 'towel' ? TOWEL_STRIDE : STRIDE;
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
    // Sittposen beror på klädläget (se applyPose), så den ställs om när kläderna byts.
    if (pose === 'sit') applyPose();
  };

  const setPose = (next: Pose, amount = 1): void => {
    const nextSlip = next === 'slip' ? Math.min(1, Math.max(0, amount)) : 0;
    if (next === pose && nextSlip === slip) return;
    pose = next;
    slip = nextSlip;
    applyPose();
  };

  const animate = (time: number, moving: boolean): void => {
    if (pose !== 'stand') return;
    const phase = moving ? Math.sin(time * 11) : 0;
    legL.pivot.rotation.x = phase * stride;
    legR.pivot.rotation.x = -phase * stride;
    armL.pivot.rotation.x = -phase * STRIDE * 0.8;
    armR.pivot.rotation.x = phase * STRIDE * 0.8;
  };

  setOutfit('gear');
  return { group, setOutfit, setPose, animate };
}
