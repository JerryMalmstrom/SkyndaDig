import * as THREE from 'three';
import type { Outfit } from '../sim/tasks';
import {
  BODY_PARTS,
  DEFAULT_HOODIE,
  GARMENTS,
  lookFor,
  EMPTY_HANDS,
  SKIN,
  type Carry,
  type Look,
  type Palette,
} from './outfits';
import { STAND, towelSafe, type Pose } from './poses';
import { buildRig } from './rig';
import { capsule, dome, part, roundedBox, tube } from './shapes';

export { EMPTY_HANDS, SKIN, type Carry } from './outfits';
export { slipAmount } from './poses';

export interface CharacterOptions {
  /** Färg på matchtröja och hjälm. */
  jersey: number;
  hair: number;
  /** Färg på tröjan i vardagskläder. */
  hoodie?: number;
  skin?: number;
  /** 1 = barn. Vuxna är lite större. */
  scale?: number;
  /** Något som skiljer figuren från de andra: keps eller jackkrage. */
  accessory?: 'cap' | 'collar';
}

export interface CharacterView {
  group: THREE.Group;
  palette: Palette;
  /** Ett av de fyra klädlägena. */
  setOutfit(outfit: Outfit): void;
  /** Ett utseende mitt i ett ombyte (se outfits.ts). */
  setLook(look: Look): void;
  setPose(pose: Pose): void;
  setCarry(carry: Carry): void;
}

/**
 * En rundad, tecknad figur med leder. Figuren är alltid påklädd: hockeyutrustning,
 * underställ, handduk från bröstet till knäna, eller vardagskläder.
 */
export function createCharacter(options: CharacterOptions): CharacterView {
  const palette: Palette = {
    jersey: options.jersey,
    hoodie: options.hoodie ?? DEFAULT_HOODIE,
    skin: options.skin ?? SKIN,
  };
  const rig = buildRig(options.hair, options.jersey);
  if (options.scale) rig.root.scale.setScalar(options.scale);
  // Granskningen i tests/clothing.ts läser paletten härifrån och vägrar granska en figur
  // som saknar den: kärnans färg måste vara ett plagg i just den här figurens palett.
  rig.root.userData.palette = palette;

  // Huvud och hals har alltid hudfärg.
  rig.head.traverse((object) => {
    if (object instanceof THREE.Mesh && (object.name === 'huvud' || object.name === 'hals')) {
      (object.material as THREE.MeshLambertMaterial).color.setHex(palette.skin);
    }
  });

  if (options.accessory === 'cap') {
    const cap = new THREE.Group();
    cap.name = 'keps';
    const crown = part(dome(0.205), 0xdc2626, 'kulle');
    crown.position.y = 0.2;
    const peak = part(roundedBox(0.22, 0.025, 0.18, 0.01), 0xdc2626, 'skärm');
    peak.position.set(0, 0.22, 0.24);
    cap.add(crown, peak);
    rig.head.add(cap);
  }
  if (options.accessory === 'collar') {
    const collar = part(tube(0.13, 0.17, 0.09, true), palette.hoodie, 'krage');
    collar.position.y = 0.03;
    (collar.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    collar.position.y += rig.head.position.y;
    rig.torso.add(collar);
  }

  // Det figuren kan bära på. Allt finns hela tiden och tänds vid behov.
  const shoulderTowel = part(capsule(0.07, 0.34), 0xfafafa, 'handduk på axeln');
  shoulderTowel.rotation.x = Math.PI / 2;
  shoulderTowel.position.set(-0.2, 0.56, 0);
  rig.torso.add(shoulderTowel);

  const handTowel = part(roundedBox(0.3, 0.1, 0.16, 0.04), 0xfafafa, 'handduk i handen');
  handTowel.position.set(0, -0.06, 0.02);
  rig.handR.add(handTowel);

  const sock = part(roundedBox(0.09, 0.26, 0.11, 0.04), 0xef4444, 'strumpa i handen');
  sock.position.set(0, -0.14, 0);
  rig.handR.add(sock);

  const pack = part(roundedBox(0.4, 0.3, 0.2, 0.07), 0xf59e0b, 'väska');
  pack.position.set(0, 0.28, -0.24);
  const stick = new THREE.Group();
  const shaft = part(roundedBox(0.045, 1.3, 0.045, 0.02), 0xfbbf24, 'klubbskaft');
  shaft.position.y = 0.55;
  const blade = part(roundedBox(0.05, 0.08, 0.3, 0.02), 0x111827, 'klubblad');
  blade.position.set(0, 1.2, 0.13);
  stick.add(shaft, blade);
  // Klubban hålls i höger hand med bladet uppåt.
  stick.position.set(0, -0.1, 0);
  stick.rotation.x = 0.25;
  rig.handR.add(stick);
  rig.torso.add(pack);

  let wearingTowel = false;
  /** Den senast begärda posen, som den var innan handduken begränsade den. */
  let lastPose: Pose = STAND;

  const applyPose = (): void => {
    // I handduk hålls stegen korta och ryggen rak, så att bål och lår stannar innanför den.
    rig.applyPose(wearingTowel ? towelSafe(lastPose) : lastPose);
  };

  const setLook = (look: Look): void => {
    for (const id of BODY_PARTS) {
      for (const mesh of rig.parts[id]) mesh.material.color.setHex(look.colors[id]);
    }
    for (const garment of GARMENTS) {
      for (const object of rig.garments[garment]) object.visible = look.show[garment];
    }
    // Kommer handduken på eller av läggs posen om, så att det inte spelar någon roll om
    // klädseln eller posen sätts först.
    const changed = wearingTowel !== look.show.towel;
    wearingTowel = look.show.towel;
    if (changed) applyPose();
  };

  const setPose = (pose: Pose): void => {
    lastPose = pose;
    applyPose();
  };

  const setCarry = (carry: Carry): void => {
    shoulderTowel.visible = carry.shoulderTowel;
    handTowel.visible = carry.handTowel;
    sock.visible = carry.sock;
    pack.visible = carry.bag;
    stick.visible = carry.bag;
  };

  setLook(lookFor('gear', palette));
  setCarry(EMPTY_HANDS);

  return {
    group: rig.root,
    palette,
    setOutfit: (outfit) => setLook(lookFor(outfit, palette)),
    setLook,
    setPose,
    setCarry,
  };
}
