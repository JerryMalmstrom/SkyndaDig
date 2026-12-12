// Vad figuren har på sig, som rena data: färg per kroppsdel och vilka plagg som syns.
// Inget Three.js här. Barnanpassningen (figuren är aldrig naken) avgörs i den här filen:
// kärnan (bål, höfter, lår) får aldrig hudfärg, i något klädläge eller ombytessteg.

import type { Outfit } from '../sim/tasks';

/** Hudfärgen. Bara huvud, hals, armar, händer, underben och fötter får ha den. */
export const SKIN = 0xf2c9a0;
export const HOCKEY_PANTS = 0x1f2937;
export const BASE_LAYER = 0x4b5563;
export const TOWEL = 0xfafafa;
export const JEANS = 0x1e3a8a;
export const SHOES = 0x111827;
export const DEFAULT_HOODIE = 0x2563eb;

/** Kroppsdelar som byter färg med kläderna. Vänster och höger sida har alltid samma färg. */
export const BODY_PARTS = [
  'torso',
  'pelvis',
  'thigh',
  'shin',
  'foot',
  'upperArm',
  'forearm',
  'hand',
] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

/** Kärnan: de delar som aldrig får vara hudfärgade. */
export const CORE_PARTS: readonly BodyPart[] = ['torso', 'pelvis', 'thigh'];

/** Plagg och utrustning som antingen syns eller inte. */
export const GARMENTS = ['helmet', 'shoulderPads', 'gloves', 'shinGuards', 'towel', 'hair'] as const;
export type Garment = (typeof GARMENTS)[number];

export interface Look {
  colors: Record<BodyPart, number>;
  show: Record<Garment, boolean>;
}

export interface Palette {
  /** Färg på matchtröja och hjälm. */
  jersey: number;
  /** Färg på tröjan i vardagskläder. */
  hoodie: number;
  skin: number;
}

const NOTHING_EXTRA: Record<Garment, boolean> = {
  helmet: false,
  shoulderPads: false,
  gloves: false,
  shinGuards: false,
  towel: false,
  hair: true,
};

/** Utseendet i ett av de fyra klädlägena. */
export function lookFor(outfit: Outfit, palette: Palette): Look {
  const { jersey, hoodie, skin } = palette;
  switch (outfit) {
    case 'gear':
      return {
        colors: {
          torso: jersey,
          pelvis: HOCKEY_PANTS,
          thigh: HOCKEY_PANTS,
          shin: jersey,
          foot: SHOES,
          upperArm: jersey,
          forearm: jersey,
          hand: skin,
        },
        show: { ...NOTHING_EXTRA, helmet: true, shoulderPads: true, gloves: true, shinGuards: true, hair: false },
      };
    case 'baseLayer':
      return {
        colors: {
          torso: BASE_LAYER,
          pelvis: BASE_LAYER,
          thigh: BASE_LAYER,
          shin: BASE_LAYER,
          foot: skin,
          upperArm: BASE_LAYER,
          forearm: BASE_LAYER,
          hand: skin,
        },
        show: { ...NOTHING_EXTRA },
      };
    case 'towel':
      return {
        colors: {
          // Kärnan är handduksvit under handduken, aldrig hudfärgad.
          torso: TOWEL,
          pelvis: TOWEL,
          thigh: TOWEL,
          shin: skin,
          foot: skin,
          upperArm: skin,
          forearm: skin,
          hand: skin,
        },
        show: { ...NOTHING_EXTRA, towel: true },
      };
    case 'clothes':
      return {
        colors: {
          torso: hoodie,
          pelvis: JEANS,
          thigh: JEANS,
          shin: JEANS,
          foot: SHOES,
          upperArm: hoodie,
          forearm: hoodie,
          hand: skin,
        },
        show: { ...NOTHING_EXTRA },
      };
  }
}

/** Framsteg (0–1) där varje del av utrustningen åker av. */
export const UNDRESS_STEPS = { helmet: 0.25, shoulderPads: 0.5, gloves: 0.7, rest: 1 } as const;

/**
 * Utseendet medan utrustningen tas av. Delarna försvinner en i taget. Det som finns under
 * är underställ, så varje mellanläge är fullt påklätt.
 */
export function undressLook(progress: number, palette: Palette): Look {
  if (progress >= UNDRESS_STEPS.rest) return lookFor('baseLayer', palette);
  const look = lookFor('gear', palette);
  if (progress >= UNDRESS_STEPS.helmet) {
    look.show.helmet = false;
    look.show.hair = true;
  }
  if (progress >= UNDRESS_STEPS.shoulderPads) look.show.shoulderPads = false;
  if (progress >= UNDRESS_STEPS.gloves) look.show.gloves = false;
  return look;
}

/**
 * Framsteg (0–1) där varje plagg kommer på: när respektive rad i momentet Rätt ordning är klar.
 */
export const DRESS_STEPS = { trousers: 1 / 3, hoodie: 2 / 3, shoes: 1 } as const;

/**
 * Utseendet medan figuren klär på sig, från handduk eller underställ.
 * Ordningen är byxor, tröja, skor. Handduken sitter kvar tills tröjan är på: den försvinner
 * i samma steg som bålen får tröjans färg, aldrig före.
 */
export function dressLook(from: 'towel' | 'baseLayer', progress: number, palette: Palette): Look {
  if (progress >= DRESS_STEPS.shoes) return lookFor('clothes', palette);
  const look = lookFor(from, palette);
  const clothes = lookFor('clothes', palette);
  if (progress >= DRESS_STEPS.trousers) {
    look.colors.shin = clothes.colors.shin;
    if (from === 'baseLayer') {
      look.colors.pelvis = clothes.colors.pelvis;
      look.colors.thigh = clothes.colors.thigh;
    }
  }
  if (progress >= DRESS_STEPS.hoodie) {
    look.colors.torso = clothes.colors.torso;
    look.colors.upperArm = clothes.colors.upperArm;
    look.colors.forearm = clothes.colors.forearm;
    look.colors.pelvis = clothes.colors.pelvis;
    look.colors.thigh = clothes.colors.thigh;
    look.show.towel = false;
  }
  return look;
}

/** Sant om kärnan är påklädd: ingen del av bål, höfter eller lår har hudfärg. */
export function isCoreClothed(look: Look, skin: number): boolean {
  return CORE_PARTS.every((part) => look.colors[part] !== skin);
}

/** Saker figuren bär på. */
export interface Carry {
  /** Hoprullad handduk över axeln (hämtad men inte använd än). */
  shoulderTowel: boolean;
  /** Liten handduk i händerna (torkar håret). */
  handTowel: boolean;
  /** Den hittade strumpan i handen. */
  sock: boolean;
  /** Väskan på ryggen och klubban i handen. */
  bag: boolean;
}

export const EMPTY_HANDS: Readonly<Carry> = {
  shoulderTowel: false,
  handTowel: false,
  sock: false,
  bag: false,
};
