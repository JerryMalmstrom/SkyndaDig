import * as THREE from 'three';
import { BODY_PARTS, HOCKEY_PANTS, type BodyPart, type Garment } from './outfits';
import type { Pose } from './poses';
import { ball, capsule, dome, part, roundedBox, tube, type Part } from './shapes';

// Figurens kropp: rundade delar som hänger i leder. Måtten är i meter för ett barn;
// vuxna skalas upp. Origo ligger på golvet mellan fötterna och figuren tittar åt +z.

/** Höftledens och midjans höjd över golvet. */
const HIP_Y = 0.62;
const THIGH = 0.3;
const SHIN = 0.3;
const HIP_X = 0.12;
const TORSO_HEIGHT = 0.52;
const SHOULDER_X = 0.29;
const SHOULDER_Y = 0.45;
const UPPER_ARM = 0.25;
const FOREARM = 0.25;
const NECK_Y = 0.53;
const HEAD_Y = 0.17;
const HEAD_RADIUS = 0.19;

/** Handduken räcker från knäna till bålens överkant. */
export const TOWEL_BOTTOM = HIP_Y - THIGH - 0.02;
export const TOWEL_TOP = HIP_Y + TORSO_HEIGHT + 0.02;
/** Handdukens halva bredd upptill och nedtill, och hur mycket smalare den är på djupet. */
export const TOWEL_RADIUS_TOP = 0.3;
export const TOWEL_RADIUS_BOTTOM = 0.33;
export const TOWEL_DEPTH_SCALE = 0.78;

export type Zone = 'core' | 'other';

export interface Rig {
  /** Flyttas och vrids av spelet. */
  root: THREE.Group;
  /** Delarna som byter färg med kläderna. */
  parts: Record<BodyPart, Part[]>;
  /** Plagg och utrustning som tänds och släcks. */
  garments: Record<Garment, THREE.Object3D[]>;
  head: THREE.Group;
  torso: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  applyPose(pose: Pose): void;
}

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
}

export function buildRig(hairColor: number, gearColor: number): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'kropp';
  root.add(body);

  const parts = Object.fromEntries(BODY_PARTS.map((id) => [id, [] as Part[]])) as Record<
    BodyPart,
    Part[]
  >;
  /** Skapar en kroppsdel och kommer ihåg vilken zon och vilket plagg den hör till. */
  const bodyPart = (
    id: BodyPart,
    zone: Zone,
    name: string,
    geometry: THREE.BufferGeometry,
  ): Part => {
    const mesh = part(geometry, 0xffffff, name);
    mesh.userData.zone = zone;
    parts[id].push(mesh);
    return mesh;
  };

  // Höfter och ben.
  const pelvis = bodyPart('pelvis', 'core', 'höfter', roundedBox(0.42, 0.2, 0.26, 0.09));
  pelvis.position.y = HIP_Y;
  body.add(pelvis);

  const leg = (side: number): Limb => {
    const upper = new THREE.Group();
    upper.position.set(side * HIP_X, HIP_Y, 0);
    const thigh = bodyPart('thigh', 'core', 'lår', capsule(0.095, THIGH));
    thigh.position.y = -THIGH / 2;
    const lower = new THREE.Group();
    lower.position.y = -THIGH;
    const shin = bodyPart('shin', 'other', 'underben', capsule(0.08, SHIN));
    shin.position.y = -SHIN / 2;
    const end = new THREE.Group();
    end.position.y = -SHIN;
    const foot = bodyPart('foot', 'other', 'fot', roundedBox(0.15, 0.09, 0.27, 0.04));
    foot.position.set(0, 0.025, 0.05);
    end.add(foot);
    lower.add(shin, end);
    upper.add(thigh, lower);
    body.add(upper);
    return { upper, lower, end };
  };
  const legL = leg(-1);
  const legR = leg(1);

  // Bål, armar och huvud vrids tillsammans i midjan.
  const torso = new THREE.Group();
  torso.position.y = HIP_Y;
  body.add(torso);
  const chest = bodyPart('torso', 'core', 'bål', roundedBox(0.44, TORSO_HEIGHT, 0.27, 0.1));
  chest.position.y = TORSO_HEIGHT / 2 + 0.01;
  torso.add(chest);

  const arm = (side: number): Limb => {
    const upper = new THREE.Group();
    upper.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    const upperArm = bodyPart('upperArm', 'other', 'överarm', capsule(0.07, UPPER_ARM + 0.06));
    upperArm.position.y = -UPPER_ARM / 2;
    const lower = new THREE.Group();
    lower.position.y = -UPPER_ARM;
    const forearm = bodyPart('forearm', 'other', 'underarm', capsule(0.06, FOREARM));
    forearm.position.y = -FOREARM / 2;
    const end = new THREE.Group();
    end.position.y = -FOREARM;
    const hand = bodyPart('hand', 'other', 'hand', ball(0.075));
    end.add(hand);
    lower.add(forearm, end);
    upper.add(upperArm, lower);
    torso.add(upper);
    return { upper, lower, end };
  };
  const armL = arm(-1);
  const armR = arm(1);

  const head = new THREE.Group();
  head.position.y = NECK_Y;
  torso.add(head);
  const neck = part(tube(0.07, 0.08, 0.1), 0xffffff, 'hals');
  neck.position.y = 0.01;
  const skull = part(ball(HEAD_RADIUS), 0xffffff, 'huvud');
  skull.position.y = HEAD_Y;
  skull.scale.y = 1.05;
  head.add(neck, skull);
  for (const side of [-1, 1]) {
    const eye = part(ball(0.028), 0x111827, side < 0 ? 'vänster öga' : 'höger öga');
    eye.castShadow = false;
    eye.position.set(side * 0.07, HEAD_Y + 0.02, 0.172);
    head.add(eye);
  }
  const mouth = part(roundedBox(0.08, 0.018, 0.02, 0.008), 0x7f1d1d, 'mun');
  mouth.castShadow = false;
  mouth.position.set(0, HEAD_Y - 0.075, 0.172);
  head.add(mouth);

  const hair = part(dome(HEAD_RADIUS + 0.012), hairColor, 'hår');
  hair.position.y = HEAD_Y + 0.025;
  hair.rotation.x = -0.3;
  head.add(hair);

  // Hjälmen: en kupa ovanför ögonen och skydd vid öronen. Ingen del sticker fram framför
  // ansiktet, så ögonen syns även snett uppifrån.
  const helmet = new THREE.Group();
  helmet.name = 'hjälm';
  const helmetDome = part(dome(HEAD_RADIUS + 0.035), gearColor, 'kupa');
  helmetDome.position.y = HEAD_Y + 0.07;
  // Kupan lutar bakåt, som en keps i nacken, så att pannan och ögonen syns.
  helmetDome.rotation.x = -0.35;
  helmet.add(helmetDome);
  for (const side of [-1, 1]) {
    const guard = part(roundedBox(0.06, 0.17, 0.2, 0.025), gearColor, 'öronskydd');
    guard.position.set(side * (HEAD_RADIUS + 0.015), HEAD_Y, -0.05);
    helmet.add(guard);
  }
  head.add(helmet);

  const shoulderPads = part(roundedBox(0.7, 0.17, 0.34, 0.08), gearColor, 'axelskydd');
  shoulderPads.position.y = SHOULDER_Y + 0.02;
  torso.add(shoulderPads);

  // Handskar och benskydd sitter på var sin led men tänds och släcks tillsammans.
  const paired = (name: string, build: () => Part, parents: THREE.Group[]): Part[] =>
    parents.map((parent) => {
      const mesh = build();
      mesh.name = name;
      parent.add(mesh);
      return mesh;
    });
  const gloveMeshes = paired(
    'handske',
    () => part(roundedBox(0.17, 0.19, 0.2, 0.06), HOCKEY_PANTS),
    [armL.end, armR.end],
  );
  const guardMeshes = paired(
    'benskydd',
    () => {
      const mesh = part(capsule(0.1, SHIN - 0.02), gearColor);
      mesh.position.set(0, -SHIN / 2, 0.025);
      return mesh;
    },
    [legL.lower, legR.lower],
  );

  // Handduken: en lätt utsvängd kjolform från knäna till bålens överkant. Den sitter på
  // kroppen, inte på bålen, och följer därför med när figuren halkar.
  const towel = part(
    tube(TOWEL_RADIUS_TOP, TOWEL_RADIUS_BOTTOM, TOWEL_TOP - TOWEL_BOTTOM),
    0xfafafa,
    'handduk',
  );
  towel.position.y = (TOWEL_TOP + TOWEL_BOTTOM) / 2;
  towel.scale.z = TOWEL_DEPTH_SCALE;
  body.add(towel);

  const applyPose = (pose: Pose): void => {
    body.position.set(0, pose.bodyY, pose.bodyZ);
    body.rotation.x = pose.bodyPitch;
    torso.rotation.set(pose.lean, pose.twist, 0);
    head.rotation.set(pose.headPitch, pose.headYaw, 0);
    // Three.js vrider en hängande del bakåt med positiv vinkel. Posen räknar framåt som
    // positivt, därav minustecknen. Knät viker underbenet bakåt, armbågen underarmen framåt.
    legL.upper.rotation.x = -pose.hipL;
    legR.upper.rotation.x = -pose.hipR;
    legL.lower.rotation.x = Math.max(0, pose.kneeL);
    legR.lower.rotation.x = Math.max(0, pose.kneeR);
    armL.upper.rotation.set(-pose.shoulderL, 0, -pose.shoulderOutL);
    armR.upper.rotation.set(-pose.shoulderR, 0, pose.shoulderOutR);
    armL.lower.rotation.x = -Math.max(0, pose.elbowL);
    armR.lower.rotation.x = -Math.max(0, pose.elbowR);
  };

  return {
    root,
    parts,
    garments: {
      helmet: [helmet],
      shoulderPads: [shoulderPads],
      gloves: gloveMeshes,
      shinGuards: guardMeshes,
      towel: [towel],
      hair: [hair],
    },
    head,
    torso,
    handL: armL.end,
    handR: armR.end,
    applyPose,
  };
}
