// Figurernas poser som rena tal: ledvinklar och kroppens läge. Inget Three.js här, så allt
// går att testa utan webbläsare. `rig.ts` är det enda stället som vrider på lederna.

/**
 * En pose. Vinklar i radianer, lägen i meter.
 * Positivt värde betyder framåt för höft, axel och lutning. Knä och armbåge kan bara böjas
 * åt ett håll och är därför aldrig negativa.
 */
export interface Pose {
  /** Kroppens höjd över normalläget (negativt = hukar). */
  bodyY: number;
  /** Kroppen förskjuten framåt. */
  bodyZ: number;
  /** Hela kroppen tippad: negativt = bakåt (halkning). */
  bodyPitch: number;
  /** Bålens lutning framåt i midjan. */
  lean: number;
  /** Bålens vridning runt ryggraden. */
  twist: number;
  headPitch: number;
  headYaw: number;
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  shoulderL: number;
  shoulderR: number;
  /** Armen lyft rakt ut åt sidan. */
  shoulderOutL: number;
  shoulderOutR: number;
  elbowL: number;
  elbowR: number;
}

export type PoseKey = keyof Pose;

export const STAND: Readonly<Pose> = {
  bodyY: 0,
  bodyZ: 0,
  bodyPitch: 0,
  lean: 0,
  twist: 0,
  headPitch: 0,
  headYaw: 0,
  hipL: 0,
  hipR: 0,
  kneeL: 0,
  kneeR: 0,
  shoulderL: 0,
  shoulderR: 0,
  shoulderOutL: 0.08,
  shoulderOutR: 0.08,
  elbowL: 0.12,
  elbowR: 0.12,
};

export const POSE_KEYS = Object.keys(STAND) as PoseKey[];

/** Mjuk start och mjukt stopp mellan 0 och 1. */
export function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export function pose(changes: Partial<Pose> = {}): Pose {
  return { ...STAND, ...changes };
}

/** Blandar två poser: 0 ger `a`, 1 ger `b`. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  const c = Math.min(1, Math.max(0, t));
  const result = { ...a };
  for (const key of POSE_KEYS) result[key] = a[key] + (b[key] - a[key]) * c;
  return result;
}

/** En nyckelbild: vid framsteget `at` (0–1) ser figuren ut som `STAND` plus `changes`. */
export type Keyframe = readonly [at: number, changes: Partial<Pose>];

/** Posen vid `progress` längs en rad nyckelbilder, med mjuka övergångar emellan. */
export function along(frames: readonly Keyframe[], progress: number): Pose {
  const p = Math.min(1, Math.max(0, progress));
  let before = frames[0];
  let after = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (p >= frames[i][0] && p <= frames[i + 1][0]) {
      before = frames[i];
      after = frames[i + 1];
      break;
    }
  }
  const span = after[0] - before[0];
  const t = span > 0 ? (p - before[0]) / span : 0;
  return blend(pose(before[1]), pose(after[1]), smooth(t));
}

/** Står och andas. */
export function standPose(time: number): Pose {
  const breath = Math.sin(time * 2.2);
  return pose({ bodyY: breath * 0.006, shoulderOutL: 0.08 + breath * 0.01, shoulderOutR: 0.08 + breath * 0.01 });
}

/** Hur många steg per sekund figuren tar (ett varv i `Math.sin` är två steg). */
export const WALK_RATE = 8;
export const RUN_RATE = 11;

/** Går eller springer. Ben och armar svänger i motfas, knän och armbågar böjs. */
export function walkPose(time: number, running: boolean): Pose {
  const phase = time * (running ? RUN_RATE : WALK_RATE);
  const swing = Math.sin(phase);
  const stride = running ? 0.75 : 0.45;
  // Knät böjs mest när benet är på väg framåt i luften.
  const kneeL = Math.max(0, Math.cos(phase)) * (running ? 1.1 : 0.6);
  const kneeR = Math.max(0, -Math.cos(phase)) * (running ? 1.1 : 0.6);
  return pose({
    bodyY: Math.abs(Math.cos(phase)) * (running ? 0.05 : 0.025),
    lean: running ? 0.22 : 0.06,
    twist: swing * 0.08,
    hipL: swing * stride,
    hipR: -swing * stride,
    kneeL,
    kneeR,
    shoulderL: -swing * stride * 0.9,
    shoulderR: swing * stride * 0.9,
    elbowL: running ? 1.2 : 0.35,
    elbowR: running ? 1.2 : 0.35,
  });
}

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
  return smooth(Math.min(falling, rising));
}

/** Halkar: tippar bakåt och hamnar på rygg. Armar och ben flaxar medan figuren faller. */
export function slipPose(amount: number, time: number): Pose {
  const a = Math.min(1, Math.max(0, amount));
  // Flaxandet är störst mitt i fallet och borta när figuren ligger still eller står.
  const flail = Math.sin(a * Math.PI) * Math.sin(time * 30);
  return pose({
    bodyPitch: (-Math.PI / 2) * a,
    bodyY: 0.2 * a,
    bodyZ: 0.7 * a,
    hipL: 0.5 * a + flail * 0.3,
    hipR: 0.2 * a - flail * 0.3,
    kneeL: 0.5 * a,
    kneeR: 0.9 * a,
    shoulderOutL: 0.08 + 1.1 * a + flail * 0.3,
    shoulderOutR: 0.08 + 1.1 * a - flail * 0.3,
    headPitch: -0.2 * a,
  });
}

/** Sitter på bänken. `variant` 1 knyter skorna, övriga sitter och gungar lite. */
export function sitPose(time: number, variant = 0): Pose {
  const sway = Math.sin(time * 1.3 + variant * 2.1);
  const base: Partial<Pose> = {
    bodyY: -0.14,
    hipL: Math.PI / 2,
    hipR: Math.PI / 2,
    kneeL: Math.PI / 2,
    kneeR: Math.PI / 2,
    lean: 0.1 + sway * 0.03,
    headYaw: sway * 0.25,
    shoulderL: 0.5,
    shoulderR: 0.5,
    elbowL: 0.6,
    elbowR: 0.6,
  };
  if (variant !== 1) return pose(base);
  const tie = Math.sin(time * 7);
  return pose({
    ...base,
    lean: 0.75,
    headPitch: 0.3,
    headYaw: 0,
    shoulderL: 1.0 + tie * 0.08,
    shoulderR: 1.0 - tie * 0.08,
    elbowL: 0.5 + tie * 0.15,
    elbowR: 0.5 - tie * 0.15,
  });
}

/** Pratar och gestikulerar med höger arm. */
export function talkPose(time: number): Pose {
  const wave = Math.sin(time * 6);
  return pose({
    headPitch: Math.sin(time * 3) * 0.06,
    headYaw: Math.sin(time * 1.7) * 0.15,
    shoulderR: 0.9 + wave * 0.15,
    shoulderOutR: 0.35,
    elbowR: 1.3 + wave * 0.35,
    shoulderOutL: 0.2,
    elbowL: 0.5,
  });
}

/** Påkommen: står med hängande axlar och tittar ned. */
export function caughtPose(time: number): Pose {
  return pose({
    lean: 0.12,
    headPitch: 0.35,
    bodyY: -0.02 + Math.sin(time * 2) * 0.004,
    shoulderOutL: 0.03,
    shoulderOutR: 0.03,
    elbowL: 0.05,
    elbowR: 0.05,
  });
}

/** Aktiviteterna som har en egen animation. `none` betyder att figuren inte gör något särskilt. */
export const ACTIVITY_KINDS = [
  'none',
  'undress',
  'packTrunk',
  'towel',
  'dryWithTowel',
  'dryWithoutTowel',
  'dress',
  'search',
  'grabBag',
  'shrug',
  'holdUp',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

const REACH_UP: Partial<Pose> = { shoulderL: 2.7, shoulderR: 2.7, elbowL: 1.4, elbowR: 1.4 };
const BEND: Partial<Pose> = {
  lean: 0.85,
  bodyY: -0.12,
  hipL: 0.25,
  hipR: 0.25,
  kneeL: 0.5,
  kneeR: 0.5,
  headPitch: 0.25,
  shoulderL: 1.1,
  shoulderR: 1.1,
  elbowL: 0.3,
  elbowR: 0.3,
};

const UNDRESS: readonly Keyframe[] = [
  [0, {}],
  // Lyfter av hjälmen.
  [0.12, REACH_UP],
  [0.25, { shoulderL: 1.6, shoulderR: 1.6, elbowL: 0.4, elbowR: 0.4 }],
  // Krånglar av axelskydden över huvudet.
  [0.38, { ...REACH_UP, lean: 0.25, headPitch: 0.4 }],
  [0.5, { shoulderOutL: 1.2, shoulderOutR: 1.2, elbowL: 0.2, elbowR: 0.2 }],
  // Drar av handskarna, en i taget.
  [0.6, { shoulderL: 1.0, shoulderR: 0.9, elbowL: 1.5, elbowR: 1.3, twist: 0.2 }],
  [0.7, { shoulderL: 0.9, shoulderR: 1.0, elbowL: 1.3, elbowR: 1.5, twist: -0.2 }],
  // Böjer sig och drar av tröja och byxor.
  [0.85, BEND],
  [1, {}],
];

const PACK: readonly Keyframe[] = [
  [0, {}],
  [0.15, BEND],
  [0.3, { ...BEND, shoulderL: 0.5, elbowL: 1.2 }],
  [0.45, BEND],
  [0.6, { ...BEND, shoulderR: 0.5, elbowR: 1.2 }],
  [0.8, BEND],
  [1, {}],
];

const TOWEL: readonly Keyframe[] = [
  [0, {}],
  [0.35, BEND],
  [0.6, { shoulderR: 1.2, elbowR: 0.8, lean: 0.2 }],
  // Slänger handduken över vänster axel.
  [0.85, { shoulderR: 2.2, elbowR: 1.9, shoulderOutR: 0.3, twist: 0.25 }],
  [1, {}],
];

// Klä på dig spelas som tre rader pilar: byxor, tröja, skor. Varje plagg har sin tredjedel
// av framsteget, och kommer på när tredjedelen är slut (se DRESS_STEPS i outfits.ts).
const DRESS: readonly Keyframe[] = [
  [0, {}],
  // Byxorna: står på höger ben och trär i vänster, sedan tvärtom.
  [0.08, { hipL: 1.0, kneeL: 1.5, lean: 0.5, shoulderL: 1.0, shoulderR: 1.0, elbowL: 0.6, elbowR: 0.6 }],
  [0.16, { hipL: 0.2, kneeL: 0.2, lean: 0.3, shoulderL: 0.6, shoulderR: 0.6 }],
  [0.24, { hipR: 1.0, kneeR: 1.5, lean: 0.5, shoulderL: 1.0, shoulderR: 1.0, elbowL: 0.6, elbowR: 0.6 }],
  [1 / 3, { shoulderL: 0.4, shoulderR: 0.4, elbowL: 1.2, elbowR: 1.2 }],
  // Tröjan: armarna rakt upp och huvudet igenom.
  [0.5, { ...REACH_UP, headPitch: 0.4 }],
  [2 / 3, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 0.3, elbowR: 0.3 }],
  // Skorna.
  [0.85, { ...BEND, kneeL: 0.9, kneeR: 0.9, bodyY: -0.2 }],
  [1, {}],
];

const GRAB: readonly Keyframe[] = [
  [0, {}],
  [0.3, BEND],
  // Väskan över axeln.
  [0.65, { shoulderL: 2.0, elbowL: 1.8, twist: -0.25, shoulderR: 0.6, elbowR: 0.9 }],
  [1, { shoulderR: 0.35, elbowR: 0.7 }],
];

// Reaktionerna börjar i stående: letandet före dem slutar där, så det blir inget ryck.
const SHRUG: readonly Keyframe[] = [
  [0, {}],
  [0.4, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 1.6, elbowR: 1.6, headYaw: 0.3 }],
  [0.7, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 1.6, elbowR: 1.6, headYaw: -0.3 }],
  [1, {}],
];

const HOLD_UP: readonly Keyframe[] = [
  [0, {}],
  [0.35, { shoulderR: 2.9, elbowR: 0.1, shoulderOutR: 0.2, headPitch: -0.3 }],
  [0.8, { shoulderR: 2.9, elbowR: 0.1, shoulderOutR: 0.2, headPitch: -0.3 }],
  [1, {}],
];

/**
 * Posen för en aktivitet vid framsteget `progress` (0–1). `time` ger små upprepade rörelser
 * (gnugga, rota, skaka) ovanpå nyckelbilderna.
 */
export function activityPose(kind: ActivityKind, progress: number, time: number): Pose {
  const p = Math.min(1, Math.max(0, progress));
  // Rörelserna ovanpå tonas in och ut, så att aktiviteten börjar och slutar i stående.
  const busy = smooth(Math.min(p, 1 - p) * 6);
  const quick = Math.sin(time * 14);
  switch (kind) {
    case 'undress':
      return along(UNDRESS, p);
    case 'packTrunk':
      return along(PACK, p);
    case 'towel':
      return along(TOWEL, p);
    case 'dress': {
      const base = along(DRESS, p);
      // Hoppar på ett ben medan byxorna dras på, alltså under första tredjedelen.
      const hopping = smooth(Math.min(p, 1 / 3 - p) * 12);
      base.bodyY += Math.abs(Math.sin(time * 9)) * 0.06 * hopping;
      return base;
    }
    case 'grabBag':
      return along(GRAB, p);
    case 'shrug':
      return along(SHRUG, p);
    case 'holdUp':
      return along(HOLD_UP, p);
    case 'dryWithTowel':
      // Gnuggar håret med handduken.
      return blend(
        pose(),
        pose({
          shoulderL: 2.5 + quick * 0.12,
          shoulderR: 2.5 - quick * 0.12,
          elbowL: 1.7 - quick * 0.2,
          elbowR: 1.7 + quick * 0.2,
          headPitch: 0.3,
          headYaw: quick * 0.2,
          lean: 0.15,
        }),
        busy,
      );
    case 'dryWithoutTowel':
      // Skakar på sig och hoppar på stället.
      return blend(
        pose(),
        pose({
          bodyY: Math.abs(Math.sin(time * 10)) * 0.08,
          twist: quick * 0.5,
          headYaw: -quick * 0.4,
          shoulderOutL: 0.7 + quick * 0.3,
          shoulderOutR: 0.7 - quick * 0.3,
          elbowL: 0.6,
          elbowR: 0.6,
          kneeL: 0.3,
          kneeR: 0.3,
          hipL: 0.15,
          hipR: 0.15,
        }),
        busy,
      );
    case 'search':
      // Hukar och rotar med händerna.
      return blend(
        pose(),
        pose({
          bodyY: -0.32,
          lean: 0.7,
          hipL: 1.0,
          hipR: 1.0,
          kneeL: 1.7,
          kneeR: 1.7,
          headPitch: 0.3,
          headYaw: Math.sin(time * 4) * 0.4,
          shoulderL: 1.2 + quick * 0.25,
          shoulderR: 1.2 - quick * 0.25,
          elbowL: 0.5 - quick * 0.2,
          elbowR: 0.5 + quick * 0.2,
        }),
        busy,
      );
    case 'none':
      return pose();
  }
}

/** Så länge varar rycket efter ett tryck i ett moment (sekunder). */
export const NUDGE_SECONDS = 0.2;

/**
 * Rycken efter trycken i ett moment. Åldrarna är sekunder sedan händelsen, eller null om
 * den inte har hänt.
 */
export interface Nudge {
  /** Ett tryck som räknades (`miniStep`). */
  step: number | null;
  /** Åt vilket håll rycket för trycket går. Växlar för vartannat tryck. */
  stepSide: 1 | -1;
  /** En träff (`miniHit`). */
  hit: number | null;
  /** En miss eller fel pil (`miniMiss`). */
  miss: number | null;
}

/** Hur långt in i rycket figuren är, 0–1, eller null om inget ryck pågår. */
function nudgePhase(age: number | null): number | null {
  if (age === null || !(age > 0) || age >= NUDGE_SECONDS) return null;
  return age / NUDGE_SECONDS;
}

/** En puckel: 0 i början och slutet, 1 i mitten, mjukt in och ut. */
function bump(phase: number): number {
  return Math.sin(phase * Math.PI) ** 2;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * Lägger rycken för trycken ovanpå en pose och ger en ny pose. Tilläggen är små och hålls
 * inom ledernas gränser. Som alla poser går resultatet genom `towelSafe` när figuren bär
 * handduk (se `characters.ts`).
 */
export function nudged(p: Pose, nudge: Nudge): Pose {
  const result = { ...p };
  const step = nudgePhase(nudge.step);
  if (step !== null) {
    // Ett ryck i bål och armar: bålen vrids och armarna drar åt var sitt håll.
    const amount = bump(step);
    result.twist += 0.14 * amount * nudge.stepSide;
    result.shoulderL += 0.2 * amount * nudge.stepSide;
    result.shoulderR -= 0.2 * amount * nudge.stepSide;
    result.elbowL += 0.15 * amount;
    result.elbowR += 0.15 * amount;
  }
  const hit = nudgePhase(nudge.hit);
  if (hit !== null) {
    // En träff: en knyck nedåt, som att trycka ned något i trunken.
    const amount = bump(hit);
    result.bodyY -= 0.05 * amount;
    result.lean += 0.12 * amount;
    result.headPitch += 0.12 * amount;
  }
  const miss = nudgePhase(nudge.miss);
  if (miss !== null) {
    // En miss: skakar på huvudet, åt ena hållet och sedan åt det andra.
    result.headYaw += 0.4 * Math.sin(miss * Math.PI) * Math.sin(miss * Math.PI * 2);
  }
  if (step === null && hit === null && miss === null) return result;
  result.shoulderL = clamp(result.shoulderL, -3.1, 3.1);
  result.shoulderR = clamp(result.shoulderR, -3.1, 3.1);
  result.elbowL = clamp(result.elbowL, 0, 2.3);
  result.elbowR = clamp(result.elbowR, 0, 2.3);
  result.headYaw = clamp(result.headYaw, -0.75, 0.75);
  result.headPitch = clamp(result.headPitch, -0.75, 0.75);
  result.bodyY = Math.max(-0.44, result.bodyY);
  return result;
}

/** Största höftvinkel och lutning som ryms innanför handduken. */
export const TOWEL_MAX_HIP = 0.2;
export const TOWEL_MAX_LEAN = 0.1;
/**
 * Så djupt figuren får huka i handduk. Med raka höfter kan benen inte vika sig under kroppen,
 * så en djupare hukning (som när den letar) skulle sänka fötterna ned i golvet.
 */
export const TOWEL_MIN_BODY_Y = -0.1;

/**
 * Gör om en pose så att bål och lår håller sig innanför handduken: små steg, nästan rak
 * rygg, ingen vridning i midjan och ingen djup hukning. Armar, knän och huvud rör sig fritt.
 */
export function towelSafe(p: Pose): Pose {
  const limit = (value: number, max: number): number => Math.min(max, Math.max(-max, value));
  return {
    ...p,
    bodyY: Math.max(TOWEL_MIN_BODY_Y, p.bodyY),
    hipL: limit(p.hipL, TOWEL_MAX_HIP),
    hipR: limit(p.hipR, TOWEL_MAX_HIP),
    lean: limit(p.lean, TOWEL_MAX_LEAN),
    twist: 0,
  };
}
