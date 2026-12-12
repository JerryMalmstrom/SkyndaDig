# Rundare figurer och animerade aktiviteter – implementationsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mål:** Figurerna i "Skynda dig!" blir rundade och ledade, varje aktivitet får en egen animation, och rummet får fler detaljer – utan att spellogiken ändras.

**Arkitektur:** Poser (`poses.ts`), klädsel (`outfits.ts`) och översättningen från speltillstånd till figur (`activity.ts`) är rena funktioner utan Three.js. `rig.ts` bygger kroppen av rundade delar i leder och är det enda stället som vrider på dem. `characters.ts` sätter ihop rig, klädsel och pose; `view.ts` ritar. Simuleringen (`src/sim/`), `main.ts` och gränssnittet rörs inte.

**Teknik:** Three.js 0.187 (inklusive `RoundedBoxGeometry` ur `three/examples`), TypeScript, Vitest, Playwright. Inga nya beroenden.

**Spec:** `docs/superpowers/specs/2026-12-12-rundare-figurer-design.md`

---

## Läs detta först

**Hårt krav (barnanpassning), går före allt annat:** figurerna visas aldrig nakna. Figuren är alltid i ett av fyra klädlägen (utrustning, underställ, handduk från bröstet till knäna, kläder), också mitt i ett ombyte, och spelaren ritas inte alls i duschbåset. Kärnan (bål, höfter, lår) har aldrig hudfärg. Testerna i `tests/clothing.ts`, `tests/characters.test.ts`, `tests/view.test.ts`, `tests/outfits.test.ts` och `tests/activity.test.ts` vaktar detta. Lätta aldrig på ett sådant test för att få det grönt: är det rött är koden fel.

**All kod i planen är körd.** Planen är skriven utifrån en fungerande referensversion: varje uppgift nedan har spelats upp i ordning i en ren kopia av repot, med `npm run typecheck` rent och `npm test` grönt efter varje uppgift (389, 410, 410, 438, 438 och 433 tester). Skriv av koden exakt. Avviker något från det planen säger ska hända: stanna och rapportera, improvisera inte.

**Arbetssätt för varje uppgift:**
- Arbeta på grenen `claude/jolly-sagan-dcafhs`. Ingen push och ingen pull request om inte den som leder arbetet säger det.
- Kör `npm test` och `npm run typecheck` före varje commit. Båda ska vara rena.
- Commit-meddelanden på svenska. Varje meddelande slutar med en tom rad och sedan raden
  `Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA`
- Installera ingenting. Kör aldrig `npx playwright install`; Chromium finns redan.
- Startar du en server: `node node_modules/vite/bin/vite.js preview --port <port> --strictPort > /dev/null 2>&1 &` och `PID=$!` på raden efter, i samma kommando och utan `cd … &&` framför. Stoppa med `kill $PID` och kontrollera med `pgrep -af "vite.js"` att den är borta.

**Koordinater:** golvet är x −7..7 (öst åt höger) och z −5..5 (z växer mot kameran). Figurer tittar åt +z när `facing` är 0. Kameran tittar snett uppifrån från söder.

## Filöversikt

| Fil | Ansvar | Uppgift |
|---|---|---|
| `src/render/poses.ts` (ny) | Poser som rena tal: stå, gå, halka, sitta, prata och alla aktiviteter | 1 |
| `src/render/outfits.ts` (ny) | Färg per kroppsdel och synliga plagg, ombytessteg, vad figuren bär på | 2 |
| `tests/bot-player.ts` (ny) | Testboten som spelar hela rundor, utbruten ur `tests/bot.test.ts` | 3 |
| `src/render/activity.ts` (ny) | Speltillstånd → aktivitet, pose, klädsel och bärlista för spelaren | 4 |
| `src/render/shapes.ts` (ny) | Rundade grundformer med delade geometrier | 5 |
| `src/render/props.ts` (ersätts) | Rundad rekvisita, trunk med lock som öppnas | 5 |
| `src/render/room.ts` (ersätts) | Ribbade bänkar, krokar, kakel, klocka, draperier, stänk | 5 |
| `src/render/rig.ts` (ny) | Kroppen: rundade delar i leder, zonmärkning, `applyPose` | 6 |
| `src/render/characters.ts` (ersätts) | En figur: rig + klädsel + pose + det den bär | 6 |
| `src/render/view.ts` (ersätts) | Synkar speltillståndet till figurer och rekvisita | 6 |
| `tests/clothing.ts` (ersätts) | Granskar det som ritas: är någon naken? | 6 |
| `README.md`, specerna | Beskrivning och genomgång i webbläsare | 7 |

---

## Uppgift 1: Poser

Rena funktioner som ger ledvinklar för varje rörelse och aktivitet. Inget Three.js.

**Filer:**
- Skapa: `src/render/poses.ts`
- Test: `tests/poses.test.ts`

- [ ] **Steg 1: Skriv testet**

Skapa `tests/poses.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_KINDS,
  activityPose,
  along,
  blend,
  caughtPose,
  pose,
  POSE_KEYS,
  RUN_RATE,
  sitPose,
  slipAmount,
  slipPose,
  smooth,
  STAND,
  standPose,
  talkPose,
  towelSafe,
  TOWEL_MAX_HIP,
  TOWEL_MAX_LEAN,
  WALK_RATE,
  walkPose,
  type Pose,
} from '../src/render/poses';

/** Största skillnaden i någon led mellan två poser. */
function difference(a: Pose, b: Pose): number {
  return Math.max(...POSE_KEYS.map((key) => Math.abs(a[key] - b[key])));
}

function samples(): Array<[string, Pose]> {
  const all: Array<[string, Pose]> = [];
  for (let time = 0; time < 3; time += 0.037) {
    all.push(['står', standPose(time)], ['går', walkPose(time, false)], ['springer', walkPose(time, true)]);
    all.push(['pratar', talkPose(time)], ['påkommen', caughtPose(time)]);
    all.push(['sitter', sitPose(time, 0)], ['knyter skor', sitPose(time, 1)]);
    all.push(['halkar', slipPose((time / 3) % 1, time)]);
    for (const kind of ACTIVITY_KINDS) all.push([kind, activityPose(kind, (time / 3) % 1, time)]);
  }
  return all;
}

describe('poser', () => {
  it('alla värden är ändliga tal', () => {
    for (const [name, p] of samples()) {
      for (const key of POSE_KEYS) expect(Number.isFinite(p[key]), `${name}.${key}`).toBe(true);
    }
  });

  it('knän och armbågar böjs bara åt rätt håll', () => {
    for (const [name, p] of samples()) {
      for (const key of ['kneeL', 'kneeR', 'elbowL', 'elbowR'] as const) {
        expect(p[key], `${name}.${key}`).toBeGreaterThanOrEqual(0);
        expect(p[key], `${name}.${key}`).toBeLessThan(2.4);
      }
    }
  });

  it('inga leder vrids orimligt långt', () => {
    for (const [name, p] of samples()) {
      expect(Math.abs(p.hipL), name).toBeLessThan(1.9);
      expect(Math.abs(p.hipR), name).toBeLessThan(1.9);
      expect(Math.abs(p.shoulderL), name).toBeLessThan(3.2);
      expect(Math.abs(p.shoulderR), name).toBeLessThan(3.2);
      expect(Math.abs(p.headYaw), name).toBeLessThan(0.8);
      expect(Math.abs(p.headPitch), name).toBeLessThan(0.8);
      // Bara halkningen lägger figuren ned.
      if (name !== 'halkar') expect(p.bodyPitch, name).toBe(0);
      expect(p.bodyY, name).toBeGreaterThan(-0.45);
    }
  });

  it('gång och löpning upprepar sig: efter ett varv är posen densamma', () => {
    for (const [running, rate] of [[false, WALK_RATE], [true, RUN_RATE]] as const) {
      const period = (2 * Math.PI) / rate;
      for (const time of [0, 0.13, 0.4]) {
        expect(difference(walkPose(time, running), walkPose(time + period, running))).toBeLessThan(1e-9);
      }
    }
  });

  it('benen går i motfas, och armarna mot benen', () => {
    const quarter = Math.PI / 2 / WALK_RATE;
    const p = walkPose(quarter, false);
    expect(p.hipL).toBeGreaterThan(0.3);
    expect(p.hipR).toBeCloseTo(-p.hipL);
    expect(p.shoulderL).toBeLessThan(0);
    expect(p.shoulderR).toBeCloseTo(-p.shoulderL);
  });

  it('löpning har längre steg och mer framåtlutning än gång', () => {
    const walk = walkPose(Math.PI / 2 / WALK_RATE, false);
    const run = walkPose(Math.PI / 2 / RUN_RATE, true);
    expect(run.hipL).toBeGreaterThan(walk.hipL);
    expect(run.lean).toBeGreaterThan(walk.lean);
  });

  it('varje aktivitet börjar i stående, så att övergången inte hackar', () => {
    // Reaktionerna efter en genomsökning börjar i stället nedhukade, där letandet slutade.
    for (const kind of ACTIVITY_KINDS) {
      if (kind === 'shrug' || kind === 'holdUp') continue;
      expect(difference(activityPose(kind, 0, 1.23), pose()), kind).toBeLessThan(0.02);
    }
  });

  it('varje aktivitet slutar i stående', () => {
    for (const kind of ACTIVITY_KINDS) {
      // Efter att ha tagit väskan håller figuren kvar armen kring klubban.
      if (kind === 'grabBag') continue;
      expect(difference(activityPose(kind, 1, 1.23), pose()), kind).toBeLessThan(0.02);
    }
  });

  it('aktiviteterna rör sig: mitt i är posen långt från stående', () => {
    for (const kind of ACTIVITY_KINDS) {
      if (kind === 'none') continue;
      expect(difference(activityPose(kind, 0.5, 0.4), pose()), kind).toBeGreaterThan(0.3);
    }
  });

  it('aktiviteterna hoppar inte: ett litet steg i framsteg ger en liten ändring', () => {
    for (const kind of ACTIVITY_KINDS) {
      for (let progress = 0; progress < 1; progress += 0.01) {
        const step = difference(activityPose(kind, progress, 2), activityPose(kind, progress + 0.01, 2));
        expect(step, `${kind} vid ${progress.toFixed(2)}`).toBeLessThan(0.5);
      }
    }
  });
});

describe('slipAmount', () => {
  it('är 0 i början och i slutet av halkningen och 1 däremellan', () => {
    expect(slipAmount(1.5, 1.5)).toBe(0);
    expect(slipAmount(0.8, 1.5)).toBe(1);
    expect(slipAmount(0, 1.5)).toBe(0);
  });

  it('tippar och reser sig gradvis', () => {
    const falling = slipAmount(1.4, 1.5);
    const rising = slipAmount(0.1, 1.5);
    expect(falling).toBeGreaterThan(0);
    expect(falling).toBeLessThan(1);
    expect(rising).toBeCloseTo(falling);
  });

  it('halkposen ligger på rygg när den är helt nere', () => {
    expect(slipPose(1, 0).bodyPitch).toBeCloseTo(-Math.PI / 2);
    expect(slipPose(0, 0).bodyPitch).toBeCloseTo(0);
  });
});

describe('hjälpfunktioner', () => {
  it('smooth går mjukt från 0 till 1 och stannar där', () => {
    expect(smooth(-1)).toBe(0);
    expect(smooth(0.5)).toBeCloseTo(0.5);
    expect(smooth(2)).toBe(1);
    expect(smooth(0.1)).toBeLessThan(0.1);
  });

  it('blend ger första posen vid 0, andra vid 1 och mitt emellan vid 0,5', () => {
    const a = pose({ lean: 0 });
    const b = pose({ lean: 1 });
    expect(blend(a, b, 0).lean).toBe(0);
    expect(blend(a, b, 1).lean).toBe(1);
    expect(blend(a, b, 0.5).lean).toBeCloseTo(0.5);
    expect(blend(a, b, 7).lean).toBe(1);
  });

  it('along följer nyckelbilderna och klarar värden utanför 0–1', () => {
    const frames = [[0, {}], [0.5, { lean: 1 }], [1, {}]] as const;
    expect(along(frames, 0).lean).toBe(0);
    expect(along(frames, 0.5).lean).toBeCloseTo(1);
    expect(along(frames, 1).lean).toBe(0);
    expect(along(frames, -3).lean).toBe(0);
    expect(along(frames, 9).lean).toBe(0);
    expect(along(frames, 0.25).lean).toBeCloseTo(0.5);
  });

  it('pose utan ändringar är stående, och är en egen kopia', () => {
    const p = pose();
    expect(p).toEqual(STAND);
    p.lean = 1;
    expect(STAND.lean).toBe(0);
  });
});

describe('towelSafe', () => {
  it('håller höfter och lutning inom det som ryms i handduken', () => {
    const wild = pose({ hipL: 1.4, hipR: -1.4, lean: 0.9, twist: 0.6, kneeL: 1.2, shoulderL: 2 });
    const safe = towelSafe(wild);
    expect(safe.hipL).toBe(TOWEL_MAX_HIP);
    expect(safe.hipR).toBe(-TOWEL_MAX_HIP);
    expect(safe.lean).toBe(TOWEL_MAX_LEAN);
    expect(safe.twist).toBe(0);
    // Armar och knän rör sig fritt.
    expect(safe.kneeL).toBe(1.2);
    expect(safe.shoulderL).toBe(2);
  });

  it('ändrar inte en pose som redan ryms', () => {
    const calm = pose({ hipL: 0.1, lean: 0.05 });
    expect(towelSafe(calm)).toEqual(calm);
  });
});
```

- [ ] **Steg 2: Kör testet och se det fallera**

Kör: `npx vitest run tests/poses.test.ts`
Väntat: FAIL – modulen `../src/render/poses` finns inte.

- [ ] **Steg 3: Skriv implementationen**

Skapa `src/render/poses.ts`:

```ts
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

const DRESS: readonly Keyframe[] = [
  [0, {}],
  // Byxorna: står på höger ben och trär i vänster, sedan tvärtom.
  [0.1, { hipL: 1.0, kneeL: 1.5, lean: 0.5, shoulderL: 1.0, shoulderR: 1.0, elbowL: 0.6, elbowR: 0.6 }],
  [0.2, { hipL: 0.2, kneeL: 0.2, lean: 0.3, shoulderL: 0.6, shoulderR: 0.6 }],
  [0.3, { hipR: 1.0, kneeR: 1.5, lean: 0.5, shoulderL: 1.0, shoulderR: 1.0, elbowL: 0.6, elbowR: 0.6 }],
  [0.4, { shoulderL: 0.4, shoulderR: 0.4, elbowL: 1.2, elbowR: 1.2 }],
  // Tröjan: armarna rakt upp och huvudet igenom.
  [0.6, { ...REACH_UP, headPitch: 0.4 }],
  [0.8, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 0.3, elbowR: 0.3 }],
  // Skorna.
  [0.9, { ...BEND, kneeL: 0.9, kneeR: 0.9, bodyY: -0.2 }],
  [1, {}],
];

const GRAB: readonly Keyframe[] = [
  [0, {}],
  [0.3, BEND],
  // Väskan över axeln.
  [0.65, { shoulderL: 2.0, elbowL: 1.8, twist: -0.25, shoulderR: 0.6, elbowR: 0.9 }],
  [1, { shoulderR: 0.35, elbowR: 0.7 }],
];

const SHRUG: readonly Keyframe[] = [
  [0, { bodyY: -0.2, lean: 0.6 }],
  [0.4, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 1.6, elbowR: 1.6, headYaw: 0.3 }],
  [0.7, { shoulderOutL: 0.9, shoulderOutR: 0.9, elbowL: 1.6, elbowR: 1.6, headYaw: -0.3 }],
  [1, {}],
];

const HOLD_UP: readonly Keyframe[] = [
  [0, { bodyY: -0.2, lean: 0.6 }],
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
      // Hoppar på ett ben medan byxorna dras på.
      const hopping = smooth(Math.min(p, 0.4 - p) * 12);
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

/** Största höftvinkel och lutning som ryms innanför handduken. */
export const TOWEL_MAX_HIP = 0.2;
export const TOWEL_MAX_LEAN = 0.1;

/**
 * Gör om en pose så att bål och lår håller sig innanför handduken: små steg, nästan rak
 * rygg och ingen vridning i midjan. Armar, knän och huvud rör sig fritt.
 */
export function towelSafe(p: Pose): Pose {
  const limit = (value: number, max: number): number => Math.min(max, Math.max(-max, value));
  return {
    ...p,
    hipL: limit(p.hipL, TOWEL_MAX_HIP),
    hipR: limit(p.hipR, TOWEL_MAX_HIP),
    lean: limit(p.lean, TOWEL_MAX_LEAN),
    twist: 0,
  };
}
```

- [ ] **Steg 4: Kör testerna**

Kör: `npx vitest run tests/poses.test.ts`
Väntat: PASS, 19 tester.

Kör sedan: `npm test && npm run typecheck`
Väntat: 389 tester gröna, typkontrollen utan utskrift av fel.

- [ ] **Steg 5: Commit**

```bash
git add src/render/poses.ts tests/poses.test.ts
git commit -m "feat: poser för rörelser och aktiviteter som rena funktioner

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 2: Klädlägen och ombytessteg

Vad figuren har på sig som rena data. Här avgörs barnanpassningen: kärnan får aldrig hudfärg, och handduken sitter kvar tills tröjan är på.

**Filer:**
- Skapa: `src/render/outfits.ts`
- Test: `tests/outfits.test.ts`

- [ ] **Steg 1: Skriv testet**

Skapa `tests/outfits.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  BODY_PARTS,
  CORE_PARTS,
  dressLook,
  DRESS_STEPS,
  GARMENTS,
  isCoreClothed,
  JEANS,
  lookFor,
  SKIN,
  TOWEL,
  undressLook,
  UNDRESS_STEPS,
  type Look,
  type Palette,
} from '../src/render/outfits';
import type { Outfit } from '../src/sim/tasks';

const PALETTE: Palette = { jersey: 0x2563eb, hoodie: 0xf59e0b, skin: SKIN };
const OUTFITS: readonly Outfit[] = ['gear', 'baseLayer', 'towel', 'clothes'];

/** Kärnan är påklädd, och har den handdukens färg så syns handduken också. */
function isDecent(look: Look): boolean {
  if (!isCoreClothed(look, PALETTE.skin)) return false;
  const towelWhite = CORE_PARTS.some((part) => look.colors[part] === TOWEL);
  return !towelWhite || look.show.towel;
}

describe('klädlägen', () => {
  it.each(OUTFITS)('%s har en färg för varje kroppsdel och ett besked för varje plagg', (outfit) => {
    const look = lookFor(outfit, PALETTE);
    for (const part of BODY_PARTS) expect(typeof look.colors[part], part).toBe('number');
    for (const garment of GARMENTS) expect(typeof look.show[garment], garment).toBe('boolean');
  });

  it.each(OUTFITS)('i %s är kärnan aldrig hudfärgad', (outfit) => {
    expect(isDecent(lookFor(outfit, PALETTE))).toBe(true);
  });

  it('handduken syns bara i handduksläget, och då är kärnan handduksvit', () => {
    for (const outfit of OUTFITS) {
      expect(lookFor(outfit, PALETTE).show.towel, outfit).toBe(outfit === 'towel');
    }
    const towel = lookFor('towel', PALETTE);
    for (const part of CORE_PARTS) expect(towel.colors[part]).toBe(TOWEL);
  });

  it('hjälm och hår syns aldrig samtidigt', () => {
    for (const outfit of OUTFITS) {
      const look = lookFor(outfit, PALETTE);
      expect(look.show.helmet && look.show.hair, outfit).toBe(false);
      expect(look.show.helmet || look.show.hair, outfit).toBe(true);
    }
  });

  it('varje anrop ger ett eget objekt som går att ändra utan att nästa påverkas', () => {
    const first = lookFor('gear', PALETTE);
    first.show.helmet = false;
    first.colors.torso = 0;
    const second = lookFor('gear', PALETTE);
    expect(second.show.helmet).toBe(true);
    expect(second.colors.torso).toBe(PALETTE.jersey);
  });

  it('isCoreClothed säger ifrån om någon del av kärnan är hudfärgad', () => {
    for (const part of CORE_PARTS) {
      const look = lookFor('baseLayer', PALETTE);
      look.colors[part] = PALETTE.skin;
      expect(isCoreClothed(look, PALETTE.skin), part).toBe(false);
    }
  });
});

describe('ta av utrustningen', () => {
  it('börjar i full utrustning och slutar i underställ', () => {
    expect(undressLook(0, PALETTE)).toEqual(lookFor('gear', PALETTE));
    expect(undressLook(1, PALETTE)).toEqual(lookFor('baseLayer', PALETTE));
  });

  it('delarna åker av i ordningen hjälm, axelskydd, handskar', () => {
    const at = (progress: number) => undressLook(progress, PALETTE).show;
    expect(at(UNDRESS_STEPS.helmet - 0.01).helmet).toBe(true);
    expect(at(UNDRESS_STEPS.helmet).helmet).toBe(false);
    expect(at(UNDRESS_STEPS.helmet).hair).toBe(true);
    expect(at(UNDRESS_STEPS.helmet).shoulderPads).toBe(true);
    expect(at(UNDRESS_STEPS.shoulderPads).shoulderPads).toBe(false);
    expect(at(UNDRESS_STEPS.shoulderPads).gloves).toBe(true);
    expect(at(UNDRESS_STEPS.gloves).gloves).toBe(false);
    expect(UNDRESS_STEPS.helmet).toBeLessThan(UNDRESS_STEPS.shoulderPads);
    expect(UNDRESS_STEPS.shoulderPads).toBeLessThan(UNDRESS_STEPS.gloves);
    expect(UNDRESS_STEPS.gloves).toBeLessThan(UNDRESS_STEPS.rest);
  });

  it('varje mellanläge är fullt påklätt', () => {
    for (let progress = 0; progress <= 1.0001; progress += 0.005) {
      expect(isDecent(undressLook(progress, PALETTE)), progress.toFixed(3)).toBe(true);
    }
  });
});

describe('klä på sig', () => {
  it.each(['towel', 'baseLayer'] as const)('från %s: börjar där och slutar i kläder', (from) => {
    expect(dressLook(from, 0, PALETTE)).toEqual(lookFor(from, PALETTE));
    expect(dressLook(from, 1, PALETTE)).toEqual(lookFor('clothes', PALETTE));
  });

  it.each(['towel', 'baseLayer'] as const)('från %s: varje mellanläge är fullt påklätt', (from) => {
    for (let progress = 0; progress <= 1.0001; progress += 0.005) {
      expect(isDecent(dressLook(from, progress, PALETTE)), progress.toFixed(3)).toBe(true);
    }
  });

  it('handduken sitter kvar tills tröjan är på', () => {
    for (let progress = 0; progress < DRESS_STEPS.hoodie; progress += 0.005) {
      expect(dressLook('towel', progress, PALETTE).show.towel, progress.toFixed(3)).toBe(true);
    }
    const dressed = dressLook('towel', DRESS_STEPS.hoodie, PALETTE);
    expect(dressed.show.towel).toBe(false);
    expect(dressed.colors.torso).toBe(PALETTE.hoodie);
    expect(dressed.colors.thigh).toBe(JEANS);
    expect(dressed.colors.pelvis).toBe(JEANS);
  });

  it('byxorna kommer före tröjan', () => {
    const trousersOn = dressLook('baseLayer', DRESS_STEPS.trousers, PALETTE);
    expect(trousersOn.colors.thigh).toBe(JEANS);
    expect(trousersOn.colors.shin).toBe(JEANS);
    expect(trousersOn.colors.torso).not.toBe(PALETTE.hoodie);
    // Under handduken syns bara underbenen bli byxor; låren är kvar innanför handduken.
    const underTowel = dressLook('towel', DRESS_STEPS.trousers, PALETTE);
    expect(underTowel.colors.shin).toBe(JEANS);
    expect(underTowel.colors.thigh).toBe(TOWEL);
    expect(DRESS_STEPS.trousers).toBeLessThan(DRESS_STEPS.hoodie);
    expect(DRESS_STEPS.hoodie).toBeLessThan(DRESS_STEPS.shoes);
  });
});
```

- [ ] **Steg 2: Kör testet och se det fallera**

Kör: `npx vitest run tests/outfits.test.ts`
Väntat: FAIL – modulen `../src/render/outfits` finns inte.

- [ ] **Steg 3: Skriv implementationen**

Skapa `src/render/outfits.ts`:

```ts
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

/** Framsteg (0–1) där varje plagg kommer på. */
export const DRESS_STEPS = { trousers: 0.4, hoodie: 0.8, shoes: 1 } as const;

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
```

- [ ] **Steg 4: Kör testerna**

Kör: `npx vitest run tests/outfits.test.ts`
Väntat: PASS, 21 tester.

Kör sedan: `npm test && npm run typecheck`
Väntat: 410 tester gröna, typkontrollen ren.

- [ ] **Steg 5: Commit**

```bash
git add src/render/outfits.ts tests/outfits.test.ts
git commit -m "feat: klädlägen och ombytessteg där kärnan aldrig är hudfärgad

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 3: Bryt ut testboten

Boten som spelar hela rundor ligger i dag inne i `tests/bot.test.ts`. Uppgift 4 och 6 behöver den för att granska varje bildruta av en runda. Inget beteende ändras.

**Filer:**
- Skapa: `tests/bot-player.ts`
- Ersätt: `tests/bot.test.ts`

- [ ] **Steg 1: Skapa hjälpfilen**

Skapa `tests/bot-player.ts`:

```ts
import { CONFIG } from '../src/config';
import { Game, findAction, type GameState, type Phase } from '../src/sim/game';
import { dist } from '../src/sim/geometry';
import { guideTarget } from '../src/sim/guide';
import { HIDING_SPOTS, SHOWER_ZONE_X } from '../src/sim/layout';
import { nextRequiredTask } from '../src/sim/tasks';
import type { InputState, Vec2 } from '../src/sim/types';

// En enkel bot som spelar hela rundor med riktiga hinder. Den följer pilen (guideTarget),
// håller in handlingsknappen när rätt sak går att göra, letar strumpan när den behövs och
// väntar när duscharna är upptagna. Den bryr sig varken om pölar, föräldern eller pratkvarnen.

// Öppningen i skiljeväggen mot duschdelen: en punkt på var sida.
const GATE_MAIN: Vec2 = { x: 3.2, z: 2.6 };
const GATE_SHOWER: Vec2 = { x: 4.8, z: 2.6 };

const STAND_STILL: InputState = { moveX: 0, moveZ: 0, action: false };
const HOLD: InputState = { moveX: 0, moveZ: 0, action: true };

/** Punkten boten ska gå mot just nu för att nå `target` utan att gå in i skiljeväggen. */
function steerPoint(pos: Vec2, target: Vec2): Vec2 {
  const targetInShowers = target.x >= SHOWER_ZONE_X;
  const inMain = pos.x < 3.5;
  const inShowers = pos.x > 4.5;
  if (targetInShowers ? inShowers : inMain) return target;
  const near = targetInShowers ? GATE_MAIN : GATE_SHOWER;
  const far = targetInShowers ? GATE_SHOWER : GATE_MAIN;
  // Mitt i öppningen eller i höjd med den: rakt igenom. Annars först till öppningen.
  const inGap = !inMain && !inShowers;
  return inGap || Math.abs(pos.z - near.z) < 0.3 ? far : near;
}

function walkToward(pos: Vec2, target: Vec2): InputState {
  const point = steerPoint(pos, target);
  const dx = point.x - pos.x;
  const dz = point.z - pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.1) return STAND_STILL;
  return { moveX: dx / d, moveZ: dz / d, action: false };
}

function nearestUnsearchedSpot(s: GameState): Vec2 | null {
  let best: Vec2 | null = null;
  HIDING_SPOTS.forEach((spot, i) => {
    if (s.sock.searched[i]) return;
    if (best === null || dist(s.player.pos, spot.pos) < dist(s.player.pos, best)) best = spot.pos;
  });
  return best;
}

export function botInput(s: GameState): InputState {
  const next = nextRequiredTask(s.tasks);
  const action = findAction(s);

  if (next === 'dress' && !s.sock.found) {
    if (action?.kind === 'search') return HOLD;
    const spot = nearestUnsearchedSpot(s);
    return spot ? walkToward(s.player.pos, spot) : STAND_STILL;
  }
  if (action?.kind === 'task' && action.task === next) return HOLD;

  // Ingen pil betyder att alla duschar är upptagna: vänta i duschdelen.
  return walkToward(s.player.pos, guideTarget(s) ?? GATE_SHOWER);
}

export interface RoundResult {
  phase: Phase;
  frames: number;
  state: GameState;
}

/**
 * Spelar en hel runda med boten.
 * @param eachFrame Anropas efter varje uppdatering, t.ex. för att granska det som ritas.
 */
export function playRound(
  seed: number,
  dt: number,
  eachFrame?: (state: GameState, frame: number) => void,
): RoundResult {
  const game = new Game();
  game.start(seed);
  // Klockan ska själv avsluta rundan efter 90 s. Några bilders marginal för flyttalsbrus.
  const maxFrames = Math.ceil(CONFIG.roundSeconds / dt) + 5;
  let frames = 0;
  while (game.state.phase === 'playing' && frames < maxFrames) {
    game.update(dt, botInput(game.state));
    frames++;
    eachFrame?.(game.state, frames);
  }
  return { phase: game.state.phase, frames, state: game.state };
}
```

- [ ] **Steg 2: Ersätt testfilen**

Ersätt hela `tests/bot.test.ts` med:

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { playRound } from './bot-player';

describe('hela rundor med riktiga hinder', () => {
  const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);
  const STEPS: readonly [string, number][] = [
    ['1/30', 1 / 30],
    ['1/60', 1 / 60],
    ['1/144', 1 / 144],
  ];

  it.each(STEPS)('en bot spelar 25 rundor med dt %s utan krasch och vinner de flesta', (_, dt) => {
    let wins = 0;
    let slips = 0;
    let parentCaught = 0;
    for (const seed of SEEDS) {
      const { phase, state } = playRound(seed, dt);
      // Varje runda tar slut inom 90 s speltid: vunnen eller förlorad, aldrig hängd.
      expect(['won', 'lost'], `frö ${seed}`).toContain(phase);
      expect(state.elapsed).toBeLessThanOrEqual(CONFIG.roundSeconds + dt);
      expect(Number.isFinite(state.player.pos.x) && Number.isFinite(state.player.pos.z)).toBe(true);
      expect(state.player.inBooth).toBeNull();
      slips += state.slips;
      parentCaught += state.parentCaught;
      if (phase === 'won') {
        wins++;
        expect(state.tasks.exit).toBe(true);
        expect(state.sock.found).toBe(true);
        expect(state.timeLeft).toBeGreaterThan(0);
      } else {
        expect(state.timeLeft).toBe(0);
      }
    }
    expect(wins / SEEDS.length).toBeGreaterThanOrEqual(0.8);
    // Hindren ska ha varit med på riktigt: boten halkar och blir påkommen ibland.
    expect(slips).toBeGreaterThan(0);
    expect(parentCaught).toBeGreaterThan(0);
  });
});
```

- [ ] **Steg 3: Kör testerna**

Kör: `npx vitest run tests/bot.test.ts`
Väntat: PASS, 3 tester (samma som före).

Kör sedan: `npm test && npm run typecheck`
Väntat: 410 tester gröna, typkontrollen ren.

- [ ] **Steg 4: Commit**

```bash
git add tests/bot-player.ts tests/bot.test.ts
git commit -m "test: bryt ut testboten så att fler tester kan spela hela rundor

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 4: Från speltillstånd till figur

En ren funktion, `playerFrame`, som för varje bildruta säger vad spelaren ska visa: syns hen, vilken pose, vilken klädsel, vad hen bär. Den läser bara simuleringens tillstånd.

**Filer:**
- Skapa: `src/render/activity.ts`
- Test: `tests/activity.test.ts`

- [ ] **Steg 1: Skriv testet**

Skapa `tests/activity.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { activityOf, playerFrame, REACTION_SECONDS } from '../src/render/activity';
import { isCoreClothed, lookFor, SKIN, type Palette } from '../src/render/outfits';
import { Game, type GameState } from '../src/sim/game';
import type { TaskId } from '../src/sim/tasks';
import { playRound } from './bot-player';

const PALETTE: Palette = { jersey: 0x2563eb, hoodie: 0xf59e0b, skin: SKIN };

function newState(done: readonly TaskId[] = []): GameState {
  const game = new Game();
  game.start(3);
  for (const task of done) game.state.tasks[task] = true;
  return game.state;
}

/** Låtsas att spelaren håller på med en handling och har kommit `progress` (0–1). */
function doing(state: GameState, key: string, progress: number): void {
  state.action = { key, label: '', progress: progress * 4, duration: 4 };
}

describe('activityOf', () => {
  it('ingen handling ger ingen aktivitet', () => {
    expect(activityOf(newState())).toEqual({ kind: 'none', progress: 0 });
  });

  it.each([
    ['task:undress:-', 'undress'],
    ['task:packTrunk:-', 'packTrunk'],
    ['task:towel:-', 'towel'],
    ['task:dress:-', 'dress'],
    ['task:grabBag:-', 'grabBag'],
    ['search:4', 'search'],
  ] as const)('handlingen %s visas som %s, med samma framsteg', (key, kind) => {
    const state = newState();
    doing(state, key, 0.25);
    expect(activityOf(state)).toEqual({ kind, progress: 0.25 });
  });

  it('torkar sig med handduk om den är hämtad, annars utan', () => {
    const withTowel = newState(['undress', 'packTrunk', 'towel', 'shower']);
    doing(withTowel, 'task:dry:-', 0.5);
    expect(activityOf(withTowel).kind).toBe('dryWithTowel');
    const without = newState(['undress', 'packTrunk', 'shower']);
    doing(without, 'task:dry:-', 0.5);
    expect(activityOf(without).kind).toBe('dryWithoutTowel');
  });

  it('duschen har ingen aktivitet: spelaren ritas inte i båset', () => {
    const state = newState(['undress', 'packTrunk']);
    doing(state, 'task:shower:1', 0.5);
    expect(activityOf(state).kind).toBe('none');
  });

  it('framsteget hålls mellan 0 och 1', () => {
    const state = newState();
    state.action = { key: 'task:undress:-', label: '', progress: 9, duration: 4 };
    expect(activityOf(state).progress).toBe(1);
  });

  it('en reaktion visas en kort stund efter en genomsökning, men inte under en ny handling', () => {
    const state = newState();
    expect(activityOf(state, { kind: 'shrug', age: REACTION_SECONDS / 2 })).toEqual({
      kind: 'shrug',
      progress: 0.5,
    });
    expect(activityOf(state, { kind: 'holdUp', age: REACTION_SECONDS + 0.1 }).kind).toBe('none');
    doing(state, 'search:1', 0.3);
    expect(activityOf(state, { kind: 'shrug', age: 0.1 }).kind).toBe('search');
  });
});

describe('playerFrame', () => {
  it('spelaren syns utom i duschbåset', () => {
    const state = newState(['undress', 'packTrunk']);
    expect(playerFrame(state, 1, PALETTE).visible).toBe(true);
    for (const booth of [0, 1, 2]) {
      state.player.inBooth = booth;
      expect(playerFrame(state, 1, PALETTE).visible, `bås ${booth}`).toBe(false);
    }
  });

  it('klädseln följer uppgifterna när inget ombyte pågår', () => {
    expect(playerFrame(newState(), 1, PALETTE).look).toEqual(lookFor('gear', PALETTE));
    expect(playerFrame(newState(['undress']), 1, PALETTE).look).toEqual(lookFor('baseLayer', PALETTE));
    const towel = newState(['undress', 'packTrunk', 'towel', 'shower']);
    expect(playerFrame(towel, 1, PALETTE).look).toEqual(lookFor('towel', PALETTE));
  });

  it('under avklädningen åker delarna av en i taget', () => {
    const state = newState();
    doing(state, 'task:undress:-', 0.3);
    const look = playerFrame(state, 1, PALETTE).look;
    expect(look.show.helmet).toBe(false);
    expect(look.show.shoulderPads).toBe(true);
  });

  it('klär på sig från handduk om hen har en, annars från underställ', () => {
    const withTowel = newState(['undress', 'packTrunk', 'towel', 'shower', 'dry']);
    doing(withTowel, 'task:dress:-', 0.5);
    expect(playerFrame(withTowel, 1, PALETTE).look.show.towel).toBe(true);
    const without = newState(['undress', 'packTrunk', 'shower', 'dry']);
    doing(without, 'task:dress:-', 0.5);
    expect(playerFrame(without, 1, PALETTE).look.show.towel).toBe(false);
  });

  it('springer bara medan rundan pågår', () => {
    const state = newState();
    state.player.moving = true;
    state.player.running = true;
    const stride = (s: GameState): number => Math.abs(playerFrame(s, 0.1, PALETTE).pose.hipL);
    expect(stride(state)).toBeGreaterThan(0.2);
    for (const phase of ['won', 'lost'] as const) {
      state.phase = phase;
      expect(stride(state), phase).toBeLessThan(0.01);
    }
  });

  it('halkar: ligger på rygg mitt i halkningen och står igen efteråt', () => {
    const state = newState();
    state.player.stunKind = 'slip';
    state.player.stunLeft = CONFIG.puddles.slipSeconds / 2;
    expect(playerFrame(state, 1, PALETTE).pose.bodyPitch).toBeCloseTo(-Math.PI / 2);
    state.player.stunKind = 'none';
    state.player.stunLeft = 0;
    expect(playerFrame(state, 1, PALETTE).pose.bodyPitch).toBe(0);
  });

  it('halkningen går före en pågående handling', () => {
    const state = newState();
    doing(state, 'task:undress:-', 0.5);
    state.player.stunKind = 'slip';
    state.player.stunLeft = CONFIG.puddles.slipSeconds / 2;
    expect(playerFrame(state, 1, PALETTE).pose.bodyPitch).toBeCloseTo(-Math.PI / 2);
  });

  it('den som blir påkommen tittar ned', () => {
    const state = newState();
    state.player.stunKind = 'talk';
    state.player.stunLeft = 2;
    expect(playerFrame(state, 1, PALETTE).pose.headPitch).toBeGreaterThan(0.2);
  });

  it('handduken ligger över axeln från att den hämtats tills duschen är klar', () => {
    const fetched = newState(['undress', 'packTrunk', 'towel']);
    expect(playerFrame(fetched, 1, PALETTE).carry.shoulderTowel).toBe(true);
    const showered = newState(['undress', 'packTrunk', 'towel', 'shower']);
    expect(playerFrame(showered, 1, PALETTE).carry.shoulderTowel).toBe(false);
    expect(playerFrame(newState(['undress']), 1, PALETTE).carry.shoulderTowel).toBe(false);
  });

  it('väskan och klubban bärs när de är tagna, och från slutet av själva tagandet', () => {
    const dressed = newState(['undress', 'packTrunk', 'shower', 'dry', 'dress']);
    expect(playerFrame(dressed, 1, PALETTE).carry.bag).toBe(false);
    doing(dressed, 'task:grabBag:-', 0.3);
    expect(playerFrame(dressed, 1, PALETTE).carry.bag).toBe(false);
    doing(dressed, 'task:grabBag:-', 0.7);
    expect(playerFrame(dressed, 1, PALETTE).carry.bag).toBe(true);
    const taken = newState(['undress', 'packTrunk', 'shower', 'dry', 'dress', 'grabBag']);
    expect(playerFrame(taken, 1, PALETTE).carry.bag).toBe(true);
  });

  it('strumpan hålls upp bara när den just har hittats', () => {
    const state = newState();
    expect(playerFrame(state, 1, PALETTE, { kind: 'holdUp', age: 0.2 }).carry.sock).toBe(true);
    expect(playerFrame(state, 1, PALETTE, { kind: 'shrug', age: 0.2 }).carry.sock).toBe(false);
    expect(playerFrame(state, 1, PALETTE).carry.sock).toBe(false);
  });

  // Barnanpassning genom en hel runda: i varje bildruta är kärnan påklädd, och spelaren
  // syns inte i något bås.
  it.each([1, 2, 3, 4, 5, 6])('är påklädd i varje bildruta av en hel runda (frö %i)', (seed) => {
    let frames = 0;
    const kinds = new Set<string>();
    playRound(seed, 1 / 30, (state) => {
      const frame = playerFrame(state, state.elapsed, PALETTE);
      frames++;
      kinds.add(frame.activity.kind);
      expect(isCoreClothed(frame.look, PALETTE.skin), `bild ${frames}`).toBe(true);
      expect(frame.visible, `bild ${frames}`).toBe(state.player.inBooth === null);
    });
    expect(frames).toBeGreaterThan(300);
    // Rundan gick igenom ombytena, inte bara stod still.
    for (const kind of ['undress', 'packTrunk', 'dress', 'grabBag', 'search']) {
      expect(kinds, kind).toContain(kind);
    }
  });
});
```

- [ ] **Steg 2: Kör testet och se det fallera**

Kör: `npx vitest run tests/activity.test.ts`
Väntat: FAIL – modulen `../src/render/activity` finns inte.

- [ ] **Steg 3: Skriv implementationen**

Skapa `src/render/activity.ts`:

```ts
// Översätter simuleringens tillstånd till det figuren ska visa: aktivitet, pose, klädsel
// och vad den bär på. Rena funktioner, så att hela kedjan går att testa utan webbläsare.

import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { outfitOf } from '../sim/tasks';
import {
  dressLook,
  lookFor,
  undressLook,
  type Carry,
  type Look,
  type Palette,
} from './outfits';
import {
  activityPose,
  caughtPose,
  slipAmount,
  slipPose,
  standPose,
  walkPose,
  type ActivityKind,
  type Pose,
} from './poses';

/** Så länge visas reaktionen efter att ett gömställe har genomsökts (sekunder). */
export const REACTION_SECONDS = 0.9;

/** En kort reaktion efter en händelse: rycker på axlarna eller håller upp strumpan. */
export interface Reaction {
  kind: 'shrug' | 'holdUp';
  /** Sekunder sedan reaktionen började. */
  age: number;
}

export interface Activity {
  kind: ActivityKind;
  /** Hur långt aktiviteten har kommit, 0–1. */
  progress: number;
}

const IDLE: Activity = { kind: 'none', progress: 0 };

/** Vilken aktivitet spelaren visar just nu, utifrån handlingen som pågår. */
export function activityOf(state: GameState, reaction: Reaction | null = null): Activity {
  const action = state.action;
  if (action.key === null || action.duration <= 0) {
    if (reaction && reaction.age < REACTION_SECONDS) {
      return { kind: reaction.kind, progress: reaction.age / REACTION_SECONDS };
    }
    return IDLE;
  }
  const progress = Math.min(1, Math.max(0, action.progress / action.duration));
  const [type, name] = action.key.split(':');
  if (type === 'search') return { kind: 'search', progress };
  switch (name) {
    case 'undress':
    case 'packTrunk':
    case 'towel':
    case 'dress':
    case 'grabBag':
      return { kind: name, progress };
    case 'dry':
      return { kind: state.tasks.towel ? 'dryWithTowel' : 'dryWithoutTowel', progress };
    default:
      // Duschen har ingen pose: spelaren ritas inte i båset.
      return IDLE;
  }
}

/** Allt som behövs för att rita spelaren i en bildruta. */
export interface PlayerFrame {
  visible: boolean;
  pose: Pose;
  look: Look;
  carry: Carry;
  activity: Activity;
}

/**
 * Spelarens utseende i den här bildrutan.
 * @param time Sekunder, driver de upprepade rörelserna.
 * @param reaction En pågående reaktion efter en genomsökning, eller null.
 */
export function playerFrame(
  state: GameState,
  time: number,
  palette: Palette,
  reaction: Reaction | null = null,
): PlayerFrame {
  const p = state.player;
  const playing = state.phase === 'playing';
  const activity = activityOf(state, reaction);
  const outfit = outfitOf(state.tasks);

  let look = lookFor(outfit, palette);
  if (activity.kind === 'undress') look = undressLook(activity.progress, palette);
  if (activity.kind === 'dress') {
    look = dressLook(outfit === 'towel' ? 'towel' : 'baseLayer', activity.progress, palette);
  }

  let pose: Pose;
  if (p.stunKind === 'slip') {
    pose = slipPose(slipAmount(p.stunLeft, CONFIG.puddles.slipSeconds), time);
  } else if (p.stunKind === 'talk' && p.stunLeft > 0) {
    pose = caughtPose(time);
  } else if (activity.kind !== 'none') {
    pose = activityPose(activity.kind, activity.progress, time);
  } else if (playing && p.moving) {
    // Efter rundans slut står simuleringen still. Då ska ingen springa på stället.
    pose = walkPose(time, p.running);
  } else {
    pose = standPose(time);
  }

  const carry: Carry = {
    // Handduken ligger över axeln från att den hämtats tills duschen är klar.
    shoulderTowel: state.tasks.towel && !state.tasks.shower && activity.kind !== 'towel',
    handTowel:
      activity.kind === 'dryWithTowel' || (activity.kind === 'towel' && activity.progress >= 0.5),
    sock: activity.kind === 'holdUp',
    bag: state.tasks.grabBag || (activity.kind === 'grabBag' && activity.progress >= 0.6),
  };

  return { visible: p.inBooth === null, pose, look, carry, activity };
}
```

- [ ] **Steg 4: Kör testerna**

Kör: `npx vitest run tests/activity.test.ts`
Väntat: PASS, 28 tester.

Kör sedan: `npm test && npm run typecheck`
Väntat: 438 tester gröna, typkontrollen ren.

- [ ] **Steg 5: Commit**

```bash
git add src/render/activity.ts tests/activity.test.ts
git commit -m "feat: översätt speltillståndet till aktivitet, pose och klädsel

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 5: Rundade former, rekvisita och rum

Grundformerna, rundad rekvisita med ett trunklock som går att öppna, och rummets detaljer: ribbade bänkar, krokar med jackor, kakel, golvbrunn, väggklocka, draperier för duschbåsen och vattenstänk. Den gamla vyn fortsätter fungera: den använder bara det som redan fanns.

**Filer:**
- Skapa: `src/render/shapes.ts`
- Ersätt: `src/render/props.ts`, `src/render/room.ts`
- Ändra: `tests/view.test.ts` (en rad)

- [ ] **Steg 1: Skapa grundformerna**

Skapa `src/render/shapes.ts`:

```ts
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Rundade grundformer. Geometrier delas mellan alla figurer och föremål som har samma mått,
// så att sex figurer inte kostar sex gånger så mycket minne.

const cache = new Map<string, THREE.BufferGeometry>();

function shared(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = build();
    cache.set(key, geometry);
  }
  return geometry;
}

/** Stående kapsel. `height` är hela höjden, inklusive de runda ändarna. */
export function capsule(radius: number, height: number): THREE.BufferGeometry {
  return shared(`capsule:${radius}:${height}`, () =>
    new THREE.CapsuleGeometry(radius, Math.max(0, height - 2 * radius), 3, 8),
  );
}

export function ball(radius: number): THREE.BufferGeometry {
  return shared(`ball:${radius}`, () => new THREE.SphereGeometry(radius, 12, 8));
}

/** Övre halvan av ett klot: hår, hjälm och mössa. */
export function dome(radius: number): THREE.BufferGeometry {
  return shared(`dome:${radius}`, () =>
    new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  );
}

/** Låda med avrundade kanter. Små lådor får enklare kanter: skillnaden syns inte i spelet. */
export function roundedBox(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  const segments = Math.max(width, height, depth) < 0.35 ? 1 : 2;
  return shared(`box:${width}:${height}:${depth}:${radius}`, () =>
    new RoundedBoxGeometry(
      width,
      height,
      depth,
      segments,
      Math.min(radius, width / 2, height / 2, depth / 2),
    ),
  );
}

/** Rör eller kon: olika radie upptill och nedtill. */
export function tube(top: number, bottom: number, height: number, open = false): THREE.BufferGeometry {
  return shared(`tube:${top}:${bottom}:${height}:${open}`, () =>
    new THREE.CylinderGeometry(top, bottom, height, 14, 1, open),
  );
}

export type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** En del med eget material (färgen byts när figuren byter kläder) som kastar skugga. */
export function part(geometry: THREE.BufferGeometry, color: number, name = ''): Part {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
  mesh.name = name;
  mesh.castShadow = true;
  return mesh;
}
```

- [ ] **Steg 2: Ersätt rekvisitan**

Ersätt hela `src/render/props.ts` med:

```ts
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
```

- [ ] **Steg 3: Ersätt rummet**

Ersätt hela `src/render/room.ts` med:

```ts
import * as THREE from 'three';
import {
  BENCH_NORTH,
  BENCH_SOUTH,
  BOOTH_Z,
  DOOR,
  PARTITION,
  ROOM,
  SHOWER_ZONE_X,
  SPOT,
} from '../sim/layout';
import type { Rect } from '../sim/types';
import { ball, dome, part, roundedBox, tube } from './shapes';

export interface BoothView {
  /** Hela båset. Skakar till när vattnet blir kallt. */
  group: THREE.Group;
  lamp: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  steam: THREE.Group;
  /** Draperiet för öppningen. `scale.z` 1 = fördraget, mindre = draget åt sidan. */
  curtain: THREE.Group;
  /** Vattenstänk ovanför väggen, och materialet de delar (färgen byts vid kallt vatten). */
  splash: THREE.Group;
  splashMaterial: THREE.MeshBasicMaterial;
}

export interface RoomView {
  group: THREE.Group;
  booths: BoothView[];
  /** Väggklockans visare. Vrids runt z: ett varv är hela rundan. */
  clockHand: THREE.Group;
}

/** Hur mycket av öppningen draperiet täcker när båset är ledigt. */
export const CURTAIN_OPEN = 0.22;

const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;

/** Rummets yttermått med väggar: det som kameran ska få med i bild. */
export const ROOM_BOUNDS = {
  minX: ROOM.minX - WALL_THICKNESS,
  maxX: ROOM.maxX + WALL_THICKNESS,
  minY: 0,
  maxY: WALL_HEIGHT,
  minZ: ROOM.minZ - WALL_THICKNESS,
  maxZ: ROOM.maxZ + WALL_THICKNESS,
} as const;
const DOOR_HALF_WIDTH = 0.7;

const COLORS = {
  floor: 0xdbe4ee,
  showerFloor: 0xb6dff0,
  wall: 0xf1f5f9,
  tile: 0x7dd3fc,
  wood: 0xb45309,
  benchBase: 0x475569,
  mySpot: 0xf59e0b,
  booth: 0x0e7490,
  boothDoor: 0x155e75,
  doorway: 0x0f172a,
  exitSign: 0x16a34a,
  hooks: 0x64748b,
  grout: 0x8fc3d8,
  curtain: 0xe0f2fe,
  chrome: 0xcbd5e1,
};

/** Stänkens färg: vanligt varmt vatten och kallt vatten. */
export const SPLASH_WARM = 0xbae6fd;
export const SPLASH_COLD = 0x2563eb;

export function box(width: number, height: number, depth: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** En låda som täcker en rektangel på golvet, från y0 och `height` uppåt. */
function boxOnRect(rect: Rect, y0: number, height: number, color: number): THREE.Mesh {
  const mesh = box(rect.maxX - rect.minX, height, rect.maxZ - rect.minZ, color);
  mesh.position.set((rect.minX + rect.maxX) / 2, y0 + height / 2, (rect.minZ + rect.maxZ) / 2);
  return mesh;
}

function floorPlane(rect: Rect, y: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rect.maxX - rect.minX, rect.maxZ - rect.minZ),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((rect.minX + rect.maxX) / 2, y, (rect.minZ + rect.maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBench(rect: Rect): THREE.Group {
  const group = new THREE.Group();
  const width = rect.maxX - rect.minX;
  const depth = rect.maxZ - rect.minZ;
  const centerX = (rect.minX + rect.maxX) / 2;
  const centerZ = (rect.minZ + rect.maxZ) / 2;
  // Sitsen: tre ribbor med mjuka kanter.
  for (const offset of [-1, 0, 1]) {
    const slat = part(roundedBox(width, 0.07, depth / 3 - 0.02, 0.03), COLORS.wood, 'ribba');
    slat.position.set(centerX, 0.455, centerZ + (offset * depth) / 3);
    slat.receiveShadow = true;
    group.add(slat);
  }
  const inset: Rect = {
    minX: rect.minX + 0.15,
    maxX: rect.maxX - 0.15,
    minZ: rect.minZ + 0.2,
    maxZ: rect.maxZ - 0.2,
  };
  group.add(boxOnRect(inset, 0, 0.41, COLORS.benchBase));
  return group;
}

/** Tunna fogar som ger kakelmönster på en yta. `across` är ytans andra riktning. */
function groutLines(
  from: number,
  to: number,
  step: number,
  place: (line: THREE.Mesh, at: number) => void,
  size: [number, number, number],
): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color: COLORS.grout });
  const geometry = new THREE.BoxGeometry(...size);
  for (let at = from + step; at < to - 1e-6; at += step) {
    const line = new THREE.Mesh(geometry, material);
    place(line, at);
    group.add(line);
  }
  return group;
}

/** Kakel i duschdelen: fogar på golvet och på östra väggen. */
function buildTiles(): THREE.Group {
  const group = new THREE.Group();
  const depth = ROOM.maxZ - ROOM.minZ;
  const width = ROOM.maxX - SHOWER_ZONE_X;
  const midX = (SHOWER_ZONE_X + ROOM.maxX) / 2;
  group.add(
    groutLines(SHOWER_ZONE_X, ROOM.maxX, 0.75, (line, x) => line.position.set(x, 0.007, 0), [0.03, 0.004, depth]),
    groutLines(ROOM.minZ, ROOM.maxZ, 0.75, (line, z) => line.position.set(midX, 0.007, z), [width, 0.004, 0.03]),
    groutLines(0, WALL_HEIGHT, 0.65, (line, y) => line.position.set(ROOM.maxX - 0.003, y, 0), [0.006, 0.03, depth]),
  );
  // Golvbrunn.
  const drain = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 16),
    new THREE.MeshLambertMaterial({ color: 0x475569 }),
  );
  drain.rotation.x = -Math.PI / 2;
  drain.position.set(4.9, 0.009, 3.4);
  group.add(drain);
  return group;
}

/** Krokar ovanför norra bänken, med jackor och ett par hjälmar på hyllan. */
function buildHooks(): THREE.Group {
  const group = new THREE.Group();
  const rail = part(
    roundedBox(BENCH_NORTH.maxX - BENCH_NORTH.minX, 0.08, 0.06, 0.02),
    COLORS.hooks,
    'kroklist',
  );
  rail.position.set((BENCH_NORTH.minX + BENCH_NORTH.maxX) / 2, 1.7, ROOM.minZ + 0.03);
  group.add(rail);
  for (let x = BENCH_NORTH.minX + 0.5; x < BENCH_NORTH.maxX; x += 1) {
    const hook = part(ball(0.045), COLORS.chrome, 'krok');
    hook.position.set(x, 1.66, ROOM.minZ + 0.09);
    group.add(hook);
  }
  // Jackor hänger där ingen sitter och inte vid spelarens plats.
  const jackets: Array<[number, number]> = [
    [-5.5, 0xdc2626],
    [-1.5, 0x0891b2],
    [2.5, 0x7c3aed],
  ];
  for (const [x, color] of jackets) {
    const jacket = part(roundedBox(0.46, 0.62, 0.12, 0.06), color, 'jacka');
    jacket.position.set(x, 1.32, ROOM.minZ + 0.1);
    group.add(jacket);
  }
  for (const [x, color] of [[-4.5, 0x16a34a], [1.5, 0x16a34a]] as Array<[number, number]>) {
    const helmet = part(dome(0.2), color, 'hjälm på hyllan');
    helmet.position.set(x, 1.74, ROOM.minZ + 0.2);
    group.add(helmet);
  }
  return group;
}

/** Väggklocka. Visaren går ett varv på en runda. */
function buildClock(): { group: THREE.Group; hand: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(-5.2, 2.15, ROOM.minZ + 0.02);
  const rim = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 24),
    new THREE.MeshLambertMaterial({ color: 0x334155 }),
  );
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 24),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  face.position.z = 0.005;
  const hand = new THREE.Group();
  hand.name = 'klockvisare';
  hand.position.z = 0.012;
  const pointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.22, 0.008),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 }),
  );
  pointer.position.y = 0.1;
  hand.add(pointer);
  group.add(rim, face, hand);
  return { group, hand };
}

/** Ett par skor som står intill bänken. */
function buildShoes(x: number, z: number, color: number): THREE.Group {
  const group = new THREE.Group();
  for (const dx of [-0.1, 0.1]) {
    const shoe = part(roundedBox(0.13, 0.1, 0.27, 0.04), color, 'sko');
    shoe.position.set(x + dx, 0.05, z);
    group.add(shoe);
  }
  return group;
}

function buildWalls(): THREE.Group {
  const group = new THREE.Group();
  const width = ROOM.maxX - ROOM.minX;
  const depth = ROOM.maxZ - ROOM.minZ;

  const north = box(width + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS, COLORS.wall);
  north.position.set(0, WALL_HEIGHT / 2, ROOM.minZ - WALL_THICKNESS / 2);
  group.add(north);

  const east = box(WALL_THICKNESS, WALL_HEIGHT, depth, COLORS.tile);
  east.position.set(ROOM.maxX + WALL_THICKNESS / 2, WALL_HEIGHT / 2, 0);
  group.add(east);

  // Västra väggen har en dörröppning mitt på.
  const westX = ROOM.minX - WALL_THICKNESS / 2;
  const segmentLength = depth / 2 - DOOR_HALF_WIDTH;
  for (const side of [-1, 1]) {
    const segment = box(WALL_THICKNESS, WALL_HEIGHT, segmentLength, COLORS.wall);
    segment.position.set(westX, WALL_HEIGHT / 2, side * (DOOR_HALF_WIDTH + segmentLength / 2));
    group.add(segment);
  }
  const lintel = box(WALL_THICKNESS, 0.5, DOOR_HALF_WIDTH * 2, COLORS.wall);
  lintel.position.set(westX, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(lintel);
  const doorway = box(0.05, WALL_HEIGHT - 0.5, DOOR_HALF_WIDTH * 2, COLORS.doorway);
  doorway.position.set(westX - 0.1, (WALL_HEIGHT - 0.5) / 2, DOOR.z);
  group.add(doorway);
  const exitSign = box(0.06, 0.22, 0.6, COLORS.exitSign);
  exitSign.position.set(ROOM.minX + 0.04, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(exitSign);

  return group;
}

function buildBooth(z: number): { group: THREE.Group; view: BoothView } {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const wall = box(1.2, 2.2, 0.08, COLORS.booth);
    wall.position.set(6.4, 1.1, z + side * 0.85);
    group.add(wall);
  }
  // Draperiet hänger i ena kanten av öppningen och dras för när någon duschar.
  const curtain = new THREE.Group();
  curtain.name = 'draperi';
  curtain.position.set(5.84, 0, z - 0.81);
  const cloth = part(roundedBox(0.06, 1.8, 1.62, 0.03), COLORS.curtain, 'draperityg');
  cloth.position.set(0, 1.05, 0.81);
  curtain.add(cloth);
  curtain.scale.z = CURTAIN_OPEN;
  const rod = part(tube(0.025, 0.025, 1.7), COLORS.chrome, 'draperistång');
  rod.rotation.x = Math.PI / 2;
  rod.position.set(5.84, 1.98, z);
  // Duschmunstycke på bakväggen.
  const pipe = part(tube(0.03, 0.03, 0.5), COLORS.chrome, 'duschrör');
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(6.75, 2.05, z);
  const head = part(tube(0.05, 0.11, 0.08), COLORS.chrome, 'duschmunstycke');
  head.position.set(6.5, 2.0, z);
  group.add(curtain, rod, pipe, head);

  // Vattenstänk som hoppar ovanför väggen när någon duschar.
  const splash = new THREE.Group();
  const splashMaterial = new THREE.MeshBasicMaterial({ color: SPLASH_WARM });
  for (let i = 0; i < 6; i++) {
    const drop = new THREE.Mesh(ball(0.05), splashMaterial);
    drop.position.set(6.1 + (i % 3) * 0.25, 2.25, z - 0.4 + (i % 2) * 0.5 + i * 0.05);
    drop.userData.phase = i * 1.1;
    splash.add(drop);
  }
  splash.visible = false;
  group.add(splash);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  lamp.position.set(5.8, 2.2, z);
  group.add(lamp);

  const steam = new THREE.Group();
  const steamMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
    // Ångmolnen ska inte släcka varandra eller annat genomskinligt bakom dem.
    depthWrite: false,
  });
  const puffs: Array<[number, number, number, number]> = [
    [6.2, 2.5, -0.3, 0.3],
    [6.5, 2.7, 0.2, 0.36],
    [6.3, 2.95, 0.05, 0.28],
    [6.65, 2.45, -0.1, 0.24],
  ];
  for (const [x, y, dz, radius] of puffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), steamMaterial);
    puff.position.set(x, y, z + dz);
    puff.userData.baseY = y;
    steam.add(puff);
  }
  steam.visible = false;
  group.add(steam);

  return { group, view: { group, lamp, steam, curtain, splash, splashMaterial } };
}

export function buildRoom(): RoomView {
  const group = new THREE.Group();

  group.add(floorPlane(ROOM, 0, COLORS.floor));
  group.add(floorPlane({ ...ROOM, minX: SHOWER_ZONE_X }, 0.005, COLORS.showerFloor));
  group.add(buildWalls());
  group.add(boxOnRect(PARTITION, 0, 2.0, COLORS.tile));
  group.add(buildBench(BENCH_NORTH));
  group.add(buildBench(BENCH_SOUTH));

  group.add(buildHooks(), buildTiles());
  const clock = buildClock();
  group.add(clock.group);
  // Skor intill norra bänken, där ingen uppgift utförs.
  group.add(buildShoes(-2.4, BENCH_NORTH.maxZ + 0.16, 0x0f172a), buildShoes(2.4, BENCH_NORTH.maxZ + 0.16, 0xdc2626));

  // Spelarens egen plats: en färgad dyna på bänken och en skylt på väggen.
  const cushion = part(roundedBox(1.1, 0.06, 0.6, 0.03), COLORS.mySpot, 'dyna');
  cushion.position.set(SPOT.x, 0.515, (BENCH_NORTH.minZ + BENCH_NORTH.maxZ) / 2);
  group.add(cushion);
  const sign = box(0.5, 0.3, 0.04, COLORS.mySpot);
  sign.position.set(SPOT.x, 2.05, ROOM.minZ + 0.02);
  group.add(sign);

  const booths: BoothView[] = [];
  for (const z of BOOTH_Z) {
    const booth = buildBooth(z);
    group.add(booth.group);
    booths.push(booth.view);
  }

  return { group, booths, clockHand: clock.hand };
}
```

- [ ] **Steg 4: Låt pöltestet känna igen pölarna på namnet**

Rummet har nu fler runda ytor (klockan, golvbrunnen), så testet kan inte längre leta efter "alla cirklar". I `tests/view.test.ts`, i testet `nya rundor lägger inte upp nya geometrier eller material för pölarna`, byt raden

```ts
        if (object instanceof THREE.Mesh && object.geometry instanceof THREE.CircleGeometry) {
```

mot

```ts
        if (object instanceof THREE.Mesh && object.name === 'pöl') {
```

- [ ] **Steg 5: Kör testerna**

Kör: `npm test && npm run typecheck`
Väntat: 438 tester gröna, typkontrollen ren.

- [ ] **Steg 6: Commit**

```bash
git add src/render/shapes.ts src/render/props.ts src/render/room.ts tests/view.test.ts
git commit -m "feat: rundad rekvisita och ett rum med kakel, krokar, klocka och draperier

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 6: Rundade figurer och animerad vy

Det stora bytet: kroppen i leder, figuren som sätter ihop allt, och vyn som använder `playerFrame`. Testerna som vaktar barnanpassningen skrivs om för de nya formerna och utökas med hela botspelade rundor där varje bildruta granskas.

**Filer:**
- Skapa: `src/render/rig.ts`
- Ersätt: `src/render/characters.ts`, `src/render/view.ts`
- Ersätt: `tests/clothing.ts`, `tests/characters.test.ts`, `tests/view.test.ts`

- [ ] **Steg 1: Ersätt granskningen av klädsel**

Ersätt hela `tests/clothing.ts` med:

```ts
import * as THREE from 'three';
import { SKIN, TOWEL } from '../src/render/outfits';

// Hjälp för testerna som vaktar att figurerna aldrig visas nakna. Allt här utgår från det som
// faktiskt ritas: synliga delar, deras färg och var de ligger. Inga interna flaggor utöver
// zonmärkningen (`userData.zone`), som själv kontrolleras av `coreParts`.

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** Så nära en färg (avstånd i RGB, 0–255 per kanal) räknas en annan färg som samma. */
const COLOR_TOLERANCE = 40;
/** Så långt utanför handduken en punkt får ligga (meter). Rundade former är inte exakta. */
const TOWEL_TOLERANCE = 0.012;

/** Delar som måste finnas i kärnan på varje figur, och hur många av varje. */
const CORE_NAMES: Readonly<Record<string, number>> = { bål: 1, höfter: 1, lår: 2 };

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

const looksLike = (mesh: Part, color: number): boolean =>
  colorDistance(colorOf(mesh), color) < COLOR_TOLERANCE;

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

/**
 * Det som är fel med klädseln hos figurerna under `root`. En tom lista betyder att alla är
 * påklädda. Reglerna, för varje figur som ritas:
 *  1. Kärnan (bål, höfter, lår) har aldrig hudfärg.
 *  2. Syns en handduk ligger hela kärnan innanför den.
 *  3. Kärna i handdukens färg utan synlig handduk godtas inte: då saknas handduken.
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
    const heads = named(figure, 'huvud');
    if (heads.length !== 1) throw new Error('figuren saknar huvud');
    // Hud är både kodens hudfärg och den färg som just den här figurens huvud har.
    const skins = [SKIN, colorOf(heads[0])];
    const towels = named(figure, 'handduk').filter(isDrawn);

    for (const mesh of coreParts(figure)) {
      if (!isDrawn(mesh)) continue;
      if (skins.some((skin) => looksLike(mesh, skin))) {
        problems.push(`${mesh.name} är hudfärgad`);
        continue;
      }
      if (towels.length > 0) {
        if (!towels.some((towel) => isUnderTowel(mesh, towel))) {
          problems.push(`${mesh.name} sticker ut ur handduken`);
        }
      } else if (looksLike(mesh, TOWEL)) {
        problems.push(`${mesh.name} är handduksvit men handduken syns inte`);
      }
    }
  }
  return problems;
}

/** Sant om delen är hudfärgad (eller så nära att den ser ut som hud). */
export function isSkinColored(mesh: THREE.Object3D): boolean {
  if (!(mesh instanceof THREE.Mesh)) throw new Error('delen är ingen mesh');
  return looksLike(mesh as Part, SKIN);
}
```

- [ ] **Steg 2: Ersätt figurtesterna**

Ersätt hela `tests/characters.test.ts` med:

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCharacter, EMPTY_HANDS, SKIN } from '../src/render/characters';
import { dressLook, lookFor, undressLook, type Palette } from '../src/render/outfits';
import {
  ACTIVITY_KINDS,
  activityPose,
  caughtPose,
  pose,
  sitPose,
  slipPose,
  standPose,
  talkPose,
  walkPose,
  type Pose,
} from '../src/render/poses';
import { buildRig } from '../src/render/rig';
import type { Outfit } from '../src/sim/tasks';
import { coreParts, isDrawn, isSkinColored, nakedParts, named } from './clothing';

const OUTFITS: readonly Outfit[] = ['gear', 'baseLayer', 'towel', 'clothes'];
const PALETTE: Palette = { jersey: 0x2563eb, hoodie: 0xf59e0b, skin: SKIN };

const newCharacter = () => createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });

/** Varje pose figuren kan hamna i, med ett namn för felmeddelanden. */
function everyPose(): Array<[string, Pose]> {
  const poses: Array<[string, Pose]> = [];
  for (let time = 0; time < 2; time += 0.05) {
    poses.push([`står ${time.toFixed(2)}`, standPose(time)]);
    poses.push([`går ${time.toFixed(2)}`, walkPose(time, false)]);
    poses.push([`springer ${time.toFixed(2)}`, walkPose(time, true)]);
    poses.push([`pratar ${time.toFixed(2)}`, talkPose(time)]);
    poses.push([`påkommen ${time.toFixed(2)}`, caughtPose(time)]);
    for (const variant of [0, 1, 2]) {
      poses.push([`sitter ${variant} ${time.toFixed(2)}`, sitPose(time, variant)]);
    }
  }
  for (let amount = 0; amount <= 1.001; amount += 0.1) {
    for (const time of [0, 0.03, 0.07]) {
      poses.push([`halkar ${amount.toFixed(1)}`, slipPose(amount, time)]);
    }
  }
  for (const kind of ACTIVITY_KINDS) {
    for (let progress = 0; progress <= 1.001; progress += 0.05) {
      for (const time of [0, 0.11, 0.23]) {
        poses.push([`${kind} ${progress.toFixed(2)}`, activityPose(kind, progress, time)]);
      }
    }
  }
  return poses;
}

describe('figurens klädsel', () => {
  it('är påklädd direkt när den skapas', () => {
    expect(nakedParts(newCharacter().group)).toEqual([]);
  });

  it.each(OUTFITS)('visar rätt plagg i klädläget %s', (outfit) => {
    const character = newCharacter();
    character.setOutfit(outfit);
    const drawn = (name: string): boolean => named(character.group, name).some(isDrawn);
    expect(drawn('kupa')).toBe(outfit === 'gear');
    expect(drawn('axelskydd')).toBe(outfit === 'gear');
    expect(drawn('handske')).toBe(outfit === 'gear');
    expect(drawn('benskydd')).toBe(outfit === 'gear');
    expect(drawn('hår')).toBe(outfit !== 'gear');
    expect(drawn('handduk')).toBe(outfit === 'towel');
  });

  it('bara armar, underben och fötter är bara i handduk', () => {
    const character = newCharacter();
    character.setOutfit('towel');
    for (const name of ['överarm', 'underarm', 'hand', 'underben', 'fot']) {
      for (const mesh of named(character.group, name)) expect(isSkinColored(mesh), name).toBe(true);
    }
    for (const mesh of coreParts(character.group)) expect(isSkinColored(mesh)).toBe(false);
  });

  it('huvudet har alltid hudfärg och ögonen syns', () => {
    const character = newCharacter();
    for (const outfit of OUTFITS) {
      character.setOutfit(outfit);
      expect(isSkinColored(named(character.group, 'huvud')[0])).toBe(true);
      expect(named(character.group, 'vänster öga').every(isDrawn)).toBe(true);
      expect(named(character.group, 'höger öga').every(isDrawn)).toBe(true);
    }
  });

  it('bär bara det den har fått', () => {
    const character = newCharacter();
    const carried = ['handduk på axeln', 'handduk i handen', 'strumpa i handen', 'väska', 'klubbskaft'];
    const drawn = (): string[] =>
      carried.filter((name) => named(character.group, name).some(isDrawn));
    expect(drawn()).toEqual([]);
    character.setCarry({ ...EMPTY_HANDS, shoulderTowel: true });
    expect(drawn()).toEqual(['handduk på axeln']);
    character.setCarry({ ...EMPTY_HANDS, bag: true });
    expect(drawn()).toEqual(['väska', 'klubbskaft']);
    character.setCarry(EMPTY_HANDS);
    expect(drawn()).toEqual([]);
  });

  it('keps och krage går att lägga till utan att klädseln påverkas', () => {
    for (const accessory of ['cap', 'collar'] as const) {
      const character = createCharacter({ jersey: 0x16a34a, hair: 0x111827, accessory, scale: 1.25 });
      for (const outfit of OUTFITS) {
        character.setOutfit(outfit);
        expect(nakedParts(character.group), `${accessory} ${outfit}`).toEqual([]);
      }
    }
  });
});

// Barnanpassning: figuren visas aldrig naken, i något klädläge, någon pose eller något
// ombytessteg. Granskningen utgår från det som ritas (se tests/clothing.ts).
describe('figuren visas aldrig naken', () => {
  const poses = everyPose();

  it.each(OUTFITS)('i klädläget %s, i varje pose och aktivitet', (outfit) => {
    const character = newCharacter();
    character.setOutfit(outfit);
    for (const [name, p] of poses) {
      character.setPose(p);
      expect(nakedParts(character.group), `${outfit}, ${name}`).toEqual([]);
    }
  });

  it('medan utrustningen tas av, i varje steg', () => {
    const character = newCharacter();
    for (let progress = 0; progress <= 1.0001; progress += 0.01) {
      character.setLook(undressLook(progress, PALETTE));
      character.setPose(activityPose('undress', progress, progress * 3));
      expect(nakedParts(character.group), `av ${progress.toFixed(2)}`).toEqual([]);
    }
  });

  it.each(['towel', 'baseLayer'] as const)('medan figuren klär på sig från %s, i varje steg', (from) => {
    const character = newCharacter();
    for (let progress = 0; progress <= 1.0001; progress += 0.01) {
      character.setLook(dressLook(from, progress, PALETTE));
      character.setPose(activityPose('dress', progress, progress * 3));
      expect(nakedParts(character.group), `på ${progress.toFixed(2)}`).toEqual([]);
    }
  });

  it('i handduk hålls även en vild pose innanför handduken', () => {
    const character = newCharacter();
    character.setOutfit('towel');
    character.setPose(pose({ hipL: 1.5, hipR: -1.5, lean: 1.2, twist: 1, kneeL: 2, bodyY: -0.3 }));
    expect(nakedParts(character.group)).toEqual([]);
  });

  // Granskningen själv: den ska slå larm när något faktiskt är fel.
  describe('granskningen slår larm', () => {
    const paint = (character: ReturnType<typeof newCharacter>, name: string, color: number): void => {
      for (const mesh of named(character.group, name)) mesh.material.color.setHex(color);
    };

    it.each(['bål', 'höfter', 'lår'])('när %s är hudfärgad', (name) => {
      const character = newCharacter();
      character.setOutfit('baseLayer');
      paint(character, name, SKIN);
      expect(nakedParts(character.group)).toContain(`${name} är hudfärgad`);
    });

    it('när bålen är hudfärgad under handduken', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      paint(character, 'bål', SKIN);
      expect(nakedParts(character.group)).toContain('bål är hudfärgad');
    });

    it('när handduken saknas i handduksläget', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      for (const towel of named(character.group, 'handduk')) towel.visible = false;
      expect(nakedParts(character.group)).not.toEqual([]);
    });

    it('när låren sticker ut ur handduken', () => {
      // Riggen direkt, utan figurens skydd som håller posen innanför handduken.
      const rig = buildRig(0x92400e, 0x2563eb);
      const look = lookFor('towel', PALETTE);
      for (const [id, meshes] of Object.entries(rig.parts)) {
        for (const mesh of meshes) mesh.material.color.setHex(look.colors[id as keyof typeof look.colors]);
      }
      for (const mesh of named(rig.root, 'huvud')) mesh.material.color.setHex(SKIN);
      rig.applyPose(pose());
      expect(nakedParts(rig.root)).toEqual([]);
      rig.applyPose(pose({ hipL: 0.9 }));
      expect(nakedParts(rig.root)).toContain('lår sticker ut ur handduken');
    });

    it('när handduken är för kort', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      for (const towel of named(character.group, 'handduk')) towel.scale.y = 0.6;
      expect(nakedParts(character.group)).not.toEqual([]);
    });

    it('när en del av kärnan har tappat sin märkning', () => {
      const character = newCharacter();
      named(character.group, 'bål')[0].userData.zone = 'other';
      expect(() => nakedParts(character.group)).toThrow('inte märkt som kärna');
    });
  });
});

describe('figurens form', () => {
  it('är ungefär lika lång som förut, så att kamera och pratbubblor stämmer', () => {
    const character = newCharacter();
    character.setOutfit('clothes');
    character.setPose(pose());
    character.group.updateMatrixWorld(true);
    // Bara det som ritas räknas: klubban och väskan finns med men är släckta.
    const bounds = new THREE.Box3();
    character.group.traverse((object) => {
      if (object instanceof THREE.Mesh && isDrawn(object)) bounds.expandByObject(object);
    });
    expect(bounds.max.y).toBeGreaterThan(1.45);
    expect(bounds.max.y).toBeLessThan(1.7);
    expect(bounds.min.y).toBeGreaterThan(-0.05);
  });

  it('är rundad: ingen del av kroppen är en kantig låda', () => {
    const character = newCharacter();
    character.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        expect(object.geometry.type, object.name).not.toBe('BoxGeometry');
      }
    });
  });

  it('en hel figur håller sig under 8 000 trianglar', () => {
    let triangles = 0;
    newCharacter().group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const geometry = object.geometry as THREE.BufferGeometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
    });
    expect(triangles).toBeLessThan(8000);
  });
});
```

- [ ] **Steg 3: Ersätt vytesterna**

Ersätt hela `tests/view.test.ts` med:

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { GameView } from '../src/render/view';
import { Game } from '../src/sim/game';
import type { GameState } from '../src/sim/game';
import { DOOR, PARENT_POS, ROOM } from '../src/sim/layout';
import { guideTarget } from '../src/sim/guide';
import { outfitOf, type Outfit, type TaskState } from '../src/sim/tasks';
import { TRUNK_LID } from '../src/render/props';
import { CURTAIN_OPEN } from '../src/render/room';
import { playRound } from './bot-player';
import { figuresIn, isDrawn, nakedParts } from './clothing';

function setup(): { scene: THREE.Scene; view: GameView; state: GameState } {
  const scene = new THREE.Scene();
  const view = new GameView(scene);
  const game = new Game();
  game.start(3);
  view.reset(game.state);
  return { scene, view, state: game.state };
}

function part(root: THREE.Object3D, name: string): THREE.Object3D {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`hittar inte ${name}`);
  return object;
}

/** Spelarens figur: spelaren är den första figuren som läggs i scenen. */
const playerFigure = (scene: THREE.Scene): THREE.Object3D => figuresIn(scene)[0];

/** Hur långt spelarens ena ben är svängt i höften. */
const playerLegSwing = (scene: THREE.Scene): number =>
  part(playerFigure(scene), 'lår').parent!.rotation.x;

/** Spelarens kropp: den del som tippar när figuren halkar. */
const playerBody = (scene: THREE.Scene): THREE.Object3D => part(playerFigure(scene), 'kropp');

/** De delar av en figur som ritas: synliga meshar vars alla föräldrar också är synliga. */
function drawnMeshes(figure: THREE.Object3D): THREE.Object3D[] {
  const drawn: THREE.Object3D[] = [];
  figure.traverse((object) => {
    if (object instanceof THREE.Mesh && isDrawn(object)) drawn.push(object);
  });
  return drawn;
}

/** Gör allt utom att springa ut, så att pilen pekar på dörren. */
function readyToLeave(state: GameState): void {
  for (const task of ['undress', 'packTrunk', 'shower', 'dry', 'dress', 'grabBag'] as const) {
    state.tasks[task] = true;
  }
  state.sock.found = true;
  // Stå i duschdelen, där föräldern inte ser en.
  state.player.pos = { x: 5, z: 3 };
}

describe('GameView', () => {
  it('går att bygga och rita utan webbläsare', () => {
    const { view, state } = setup();
    expect(() => view.sync(state, 1)).not.toThrow();
  });

  it('figurerna springer bara medan rundan pågår', () => {
    const { scene, view, state } = setup();
    state.player.moving = true;
    view.sync(state, 0.1);
    expect(Math.abs(playerLegSwing(scene))).toBeGreaterThan(0.1);

    for (const phase of ['won', 'lost'] as const) {
      state.phase = phase;
      view.sync(state, 0.1);
      expect(Math.abs(playerLegSwing(scene)), phase).toBeLessThan(0.01);
    }
  });

  it('pilen pekar på dörren när vägen är fri', () => {
    const { scene, view, state } = setup();
    readyToLeave(state);
    view.sync(state, 1);
    expect(guideTarget(state)).toBe(DOOR);
    expect(part(scene, 'pil').visible).toBe(true);
    expect(part(scene, 'utropstecken').visible).toBe(false);
  });

  it('pilen göms vid dörren när det knackar eller föräldern står där', () => {
    const { scene, view, state } = setup();
    readyToLeave(state);
    for (const phase of ['warning', 'watching', 'talking'] as const) {
      state.parent.phase = phase;
      view.sync(state, 1);
      expect(part(scene, 'pil').visible, phase).toBe(false);
    }
    state.parent.phase = 'warning';
    view.sync(state, 1);
    expect(part(scene, 'utropstecken').visible).toBe(true);
  });

  it('pilen mot andra mål än dörren syns även när föräldern står i dörren', () => {
    const { scene, view, state } = setup();
    state.player.pos = { x: 5, z: 3 };
    state.parent.phase = 'watching';
    view.sync(state, 1);
    expect(guideTarget(state)).not.toBe(DOOR);
    expect(part(scene, 'pil').visible).toBe(true);
  });

  it('synfältet håller sig innanför rummets väggar', () => {
    const { scene, view, state } = setup();
    view.sync(state, 1);
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(part(scene, 'synfält'));
    expect(bounds.min.x).toBeGreaterThanOrEqual(ROOM.minX - 1e-6);
    expect(bounds.max.x).toBeLessThanOrEqual(ROOM.maxX);
    expect(bounds.min.z).toBeGreaterThanOrEqual(ROOM.minZ);
    expect(bounds.max.z).toBeLessThanOrEqual(ROOM.maxZ);
    expect(bounds.min.x).toBeLessThan(PARENT_POS.x);
  });

  it('halkningen tippar spelaren gradvis och reser hen igen', () => {
    const { scene, view, state } = setup();
    const body = playerBody(scene);
    const tiltAt = (stunLeft: number): number => {
      state.player.stunKind = stunLeft > 0 ? 'slip' : 'none';
      state.player.stunLeft = stunLeft;
      view.sync(state, 1);
      return body.rotation.x;
    };
    expect(tiltAt(1.5)).toBeCloseTo(0);
    const falling = tiltAt(1.4);
    expect(falling).toBeLessThan(0);
    expect(falling).toBeGreaterThan(-Math.PI / 2);
    expect(tiltAt(0.8)).toBeCloseTo(-Math.PI / 2);
    const rising = tiltAt(0.1);
    expect(rising).toBeLessThan(0);
    expect(rising).toBeGreaterThan(-Math.PI / 2);
    expect(tiltAt(0)).toBeCloseTo(0);
  });

  it('nya rundor lägger inte upp nya geometrier eller material för pölarna', () => {
    const { scene, view, state } = setup();
    const puddleResources = (): Set<unknown> => {
      const found = new Set<unknown>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object.name === 'pöl') {
          found.add(object.geometry);
          found.add(object.material);
        }
      });
      return found;
    };
    const before = puddleResources();
    expect(before.size).toBe(2);
    const game = new Game();
    game.start(8);
    view.reset(game.state);
    expect(puddleResources()).toEqual(before);
    expect(state.puddles.puddles.length).toBeGreaterThan(0);
  });

  // Barnanpassning: figurerna visas aldrig nakna, och den som duschar syns inte alls.
  describe('barnanpassning', () => {
    it.each([0, 1, 2])('spelaren ritas inte medan hen står i duschbås %i', (booth) => {
      const { scene, view, state } = setup();
      state.tasks.undress = state.tasks.packTrunk = true;
      state.player.inBooth = booth;
      view.sync(state, 1);
      expect(drawnMeshes(playerFigure(scene))).toEqual([]);

      // Inte heller om rundan tar slut medan hen står där.
      for (const phase of ['won', 'lost'] as const) {
        state.phase = phase;
        view.sync(state, 2);
        expect(drawnMeshes(playerFigure(scene)), phase).toEqual([]);
      }
    });

    it('spelaren ritas igen när hen har lämnat båset', () => {
      const { scene, view, state } = setup();
      state.player.inBooth = 1;
      view.sync(state, 1);
      expect(drawnMeshes(playerFigure(scene))).toEqual([]);

      state.player.inBooth = null;
      view.sync(state, 1.1);
      const drawn = drawnMeshes(playerFigure(scene));
      expect(drawn).toContain(part(playerFigure(scene), 'bål'));
      expect(drawn).toContain(part(playerFigure(scene), 'huvud'));
    });

    /** Uppgifter som ger vart och ett av de fyra klädlägena. */
    const DRESSED: ReadonlyArray<{ outfit: Outfit; done: ReadonlyArray<keyof TaskState> }> = [
      { outfit: 'gear', done: [] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk'] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk', 'towel'] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk', 'shower'] },
      { outfit: 'towel', done: ['undress', 'packTrunk', 'towel', 'shower'] },
      { outfit: 'towel', done: ['undress', 'packTrunk', 'towel', 'shower', 'dry'] },
      { outfit: 'clothes', done: ['undress', 'packTrunk', 'towel', 'shower', 'dry', 'dress'] },
    ];

    it.each(DRESSED)('ingen figur i scenen visas naken ($outfit, klart: $done)', (dressed) => {
      const { outfit, done } = dressed;
      const { scene, view, state } = setup();
      for (const task of done) state.tasks[task] = true;
      expect(outfitOf(state.tasks)).toBe(outfit);
      const slipSeconds = CONFIG.puddles.slipSeconds;
      const check = (what: string): void => {
        expect(nakedParts(scene), `${outfit}, ${what}`).toEqual([]);
      };

      // Stående.
      view.sync(state, 0.5);
      check('stående');

      // Gående och springande, genom ett helt steg.
      state.player.moving = true;
      state.chatty.moving = true;
      for (let time = 1; time < 1.6; time += 0.02) {
        view.sync(state, time);
        check(`gående vid ${time.toFixed(2)}`);
      }

      // Halkande: omkull, liggande och på väg upp igen.
      state.player.moving = false;
      state.player.stunKind = 'slip';
      const body = playerBody(scene);
      let flattest = 0;
      for (const fraction of [1, 0.95, 0.93, 0.87, 0.5, 0.13, 0.07, 0.03]) {
        state.player.stunLeft = slipSeconds * fraction;
        view.sync(state, 2);
        flattest = Math.min(flattest, body.rotation.x);
        check(`halkande med ${state.player.stunLeft.toFixed(2)} s kvar`);
      }
      expect(flattest).toBeCloseTo(-Math.PI / 2);

      // Uppe igen, och när rundan är slut.
      state.player.stunKind = 'none';
      state.player.stunLeft = 0;
      for (const phase of ['playing', 'won', 'lost'] as const) {
        state.phase = phase;
        view.sync(state, 3);
        check(`efteråt, ${phase}`);
      }
    });

    it('granskningen ser alla sex figurerna: spelaren, pratkvarnen, föräldern och bänksittarna', () => {
      const { scene, view, state } = setup();
      view.sync(state, 1);
      expect(figuresIn(scene)).toHaveLength(6);
    });

    // Hela rundor med riktiga hinder: allt som ritas granskas, bildruta för bildruta.
    it.each([1, 2, 3])('ingen visas naken under en hel runda (frö %i)', (seed) => {
      const scene = new THREE.Scene();
      const view = new GameView(scene);
      let checked = 0;
      let first = true;
      playRound(seed, 1 / 30, (state, frame) => {
        if (first) view.reset(state);
        first = false;
        view.sync(state, state.elapsed);
        const figure = playerFigure(scene);
        expect(figure.visible, `bild ${frame}`).toBe(state.player.inBooth === null);
        // Var tredje bildruta räcker för klädseln och håller testet snabbt.
        if (frame % 3 === 0) {
          expect(nakedParts(scene), `bild ${frame}`).toEqual([]);
          checked++;
        }
      });
      expect(checked).toBeGreaterThan(100);
    });
  });

  describe('rekvisita som rör sig', () => {
    it('trunkens lock står öppet medan spelaren packar och är annars stängt', () => {
      const { scene, view, state } = setup();
      const lid = part(scene, TRUNK_LID);
      view.sync(state, 1);
      expect(lid.rotation.x).toBeCloseTo(0);
      state.tasks.undress = true;
      state.action = { key: 'task:packTrunk:-', label: '', progress: 1, duration: 2 };
      view.sync(state, 1.1);
      expect(lid.rotation.x).toBeLessThan(-1);
      state.action = { key: null, label: '', progress: 0, duration: 0 };
      view.sync(state, 1.2);
      expect(lid.rotation.x).toBeCloseTo(0);
    });

    it('draperiet dras för när ett bås är upptaget och undan när det blir ledigt', () => {
      const { scene, view, state } = setup();
      const curtains: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.name === 'draperi') curtains.push(object);
      });
      expect(curtains).toHaveLength(3);
      state.showers.booths.forEach((booth, i) => {
        booth.occupant = i === 0 ? 'npc' : 'none';
      });
      for (let i = 0; i < 60; i++) view.sync(state, i / 30);
      expect(curtains[0].scale.z).toBeCloseTo(1, 2);
      expect(curtains[1].scale.z).toBeCloseTo(CURTAIN_OPEN, 2);
      state.showers.booths[0].occupant = 'none';
      for (let i = 0; i < 60; i++) view.sync(state, 2 + i / 30);
      expect(curtains[0].scale.z).toBeCloseTo(CURTAIN_OPEN, 2);
    });

    it('väggklockans visare går ett varv på en runda', () => {
      const { scene, view, state } = setup();
      const hand = part(scene, 'klockvisare');
      view.sync(state, 0);
      expect(hand.rotation.z).toBeCloseTo(0);
      state.elapsed = 45;
      state.timeLeft = 45;
      view.sync(state, 1);
      expect(hand.rotation.z).toBeCloseTo(-Math.PI);
    });

    it('väskan och klubban försvinner från sin plats när spelaren bär dem', () => {
      const { scene, view, state } = setup();
      const carried = (): boolean => isDrawn(part(playerFigure(scene), 'klubbskaft'));
      view.sync(state, 1);
      expect(carried()).toBe(false);
      readyToLeave(state);
      view.sync(state, 2);
      expect(carried()).toBe(true);
      // Klubban som stod lutad mot väggen är borta: bara den burna ritas.
      let standing = 0;
      scene.traverse((object) => {
        if (object.name === 'skaft' && isDrawn(object)) standing++;
      });
      expect(standing).toBe(0);
    });

    it('efter en tom genomsökning rycker spelaren på axlarna, efter ett fynd hålls strumpan upp', () => {
      const { scene, view, state } = setup();
      const sock = part(playerFigure(scene), 'strumpa i handen');
      state.events = [{ type: 'searchedEmpty', line: 'Tomt.' }];
      view.sync(state, 1);
      state.events = [];
      view.sync(state, 1.3);
      expect(isDrawn(sock)).toBe(false);
      state.events = [{ type: 'sockFound' }];
      view.sync(state, 2);
      state.events = [];
      view.sync(state, 2.3);
      expect(isDrawn(sock)).toBe(true);
      view.sync(state, 4);
      expect(isDrawn(sock)).toBe(false);
    });
  });

  it('hela scenen håller sig under 60 000 trianglar', () => {
    const { scene, view, state } = setup();
    view.sync(state, 1);
    let triangles = 0;
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const geometry = object.geometry as THREE.BufferGeometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
    });
    expect(triangles).toBeLessThan(60000);
  });
});
```

- [ ] **Steg 4: Kör testerna och se dem fallera**

Kör: `npx vitest run tests/characters.test.ts tests/view.test.ts`
Väntat: FAIL – `../src/render/rig` finns inte, och `characters.ts` saknar `EMPTY_HANDS`.

- [ ] **Steg 5: Skapa kroppen**

Skapa `src/render/rig.ts`:

```ts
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
```

- [ ] **Steg 6: Ersätt figuren**

Ersätt hela `src/render/characters.ts` med:

```ts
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
import { towelSafe, type Pose } from './poses';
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

  const setLook = (look: Look): void => {
    for (const id of BODY_PARTS) {
      for (const mesh of rig.parts[id]) mesh.material.color.setHex(look.colors[id]);
    }
    for (const garment of GARMENTS) {
      for (const object of rig.garments[garment]) object.visible = look.show[garment];
    }
    wearingTowel = look.show.towel;
  };

  const setPose = (pose: Pose): void => {
    // I handduk hålls stegen korta och ryggen rak, så att bål och lår stannar innanför den.
    rig.applyPose(wearingTowel ? towelSafe(pose) : pose);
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
```

- [ ] **Steg 7: Ersätt vyn**

Ersätt hela `src/render/view.ts` med:

```ts
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { guideTarget } from '../sim/guide';
import { BAG, BENCH_NORTH, BENCH_SOUTH, DOOR, PARENT_POS, ROOM, SPOT, TRUNK } from '../sim/layout';
import type { Outfit } from '../sim/tasks';
import { playerFrame, REACTION_SECONDS, type Reaction } from './activity';
import { createCharacter, type CharacterView } from './characters';
import { sitPose, smooth, standPose, talkPose, walkPose } from './poses';
import {
  createArrow,
  createBag,
  createExclamation,
  createPuddle,
  createSock,
  createStick,
  createTrunk,
  createVisionCone,
  HIDING_DECOR,
  openTrunk,
} from './props';
import { buildRoom, CURTAIN_OPEN, SPLASH_COLD, SPLASH_WARM, type RoomView } from './room';

const LAMP_FREE = 0x22c55e;
const LAMP_BUSY = 0xef4444;

/** Lagkamrater som bara sitter på bänkarna som dekoration. */
const SEATED: ReadonlyArray<{ x: number; north: boolean; outfit: Outfit; jersey: number; hair: number }> = [
  { x: -3, north: true, outfit: 'gear', jersey: 0x16a34a, hair: 0x78350f },
  { x: 1, north: false, outfit: 'clothes', jersey: 0x16a34a, hair: 0x111827 },
  { x: -5, north: false, outfit: 'baseLayer', jersey: 0x16a34a, hair: 0xfcd34d },
];

/** Ritar spelets tillstånd i 3D. Läser bara simuleringen, ändrar den aldrig. */
export class GameView {
  private readonly room: RoomView;
  private readonly player: CharacterView;
  private readonly chatty: CharacterView;
  private readonly parent: CharacterView;
  private readonly arrow: THREE.Group;
  private readonly exclamation: THREE.Group;
  private readonly cone: THREE.Mesh;
  private readonly sock: THREE.Mesh;
  private readonly bag: THREE.Group;
  private readonly stick: THREE.Group;
  private readonly trunk: THREE.Group;
  private readonly seated: CharacterView[] = [];
  private readonly puddles = new THREE.Group();
  /** Reaktionen efter senaste genomsökningen, och när den började. */
  private reaction: { kind: Reaction['kind']; since: number } | null = null;

  constructor(scene: THREE.Scene) {
    this.room = buildRoom();
    scene.add(this.room.group, this.puddles);

    this.player = createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });
    this.chatty = createCharacter({
      jersey: 0x16a34a,
      hair: 0xdc2626,
      hoodie: 0x16a34a,
      accessory: 'cap',
    });
    this.chatty.setOutfit('clothes');
    this.parent = createCharacter({
      jersey: 0x7c3aed,
      hair: 0x374151,
      hoodie: 0x7c3aed,
      scale: 1.25,
      accessory: 'collar',
    });
    this.parent.setOutfit('clothes');
    this.parent.group.position.set(PARENT_POS.x, 0, PARENT_POS.z);
    this.parent.group.rotation.y = Math.PI / 2;
    scene.add(this.player.group, this.chatty.group, this.parent.group);

    for (const mate of SEATED) {
      const character = createCharacter({ jersey: mate.jersey, hair: mate.hair, hoodie: 0x0891b2 });
      character.setOutfit(mate.outfit);
      const bench = mate.north ? BENCH_NORTH : BENCH_SOUTH;
      character.group.position.set(mate.x, 0, (bench.minZ + bench.maxZ) / 2);
      character.group.rotation.y = mate.north ? 0 : Math.PI;
      scene.add(character.group);
      this.seated.push(character);
    }

    this.trunk = createTrunk(0x1d4ed8);
    this.trunk.position.set(TRUNK.x, 0, TRUNK.z - 0.25);
    this.bag = createBag(0xf59e0b);
    this.bag.position.set(BAG.x, 0, BAG.z - 0.25);
    this.stick = createStick();
    this.stick.position.set(SPOT.x + 0.7, 0, BENCH_NORTH.maxZ + 0.05);
    scene.add(this.trunk, this.bag, this.stick);

    for (const decor of HIDING_DECOR) {
      const prop = decor.build();
      prop.position.x = decor.prop.x;
      prop.position.z = decor.prop.z;
      scene.add(prop);
    }

    this.sock = createSock();
    this.arrow = createArrow();
    this.exclamation = createExclamation();
    this.exclamation.position.set(DOOR.x + 0.2, 2.5, DOOR.z);
    const halfAngle = (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
    this.cone = createVisionCone(
      CONFIG.parent.coneRange,
      halfAngle,
      CONFIG.parent.closeRange,
      PARENT_POS.x - ROOM.minX,
    );
    this.cone.position.x = PARENT_POS.x;
    this.cone.position.z = PARENT_POS.z;
    scene.add(this.sock, this.arrow, this.exclamation, this.cone);
  }

  /** Bygger om det som slumpas per runda. Anropas när en runda startar. */
  reset(state: GameState): void {
    // Pölarna delar geometri och material (se createPuddle), så det räcker att plocka bort dem.
    this.puddles.clear();
    for (const puddle of state.puddles.puddles) {
      const mesh = createPuddle(CONFIG.puddles.radius);
      mesh.position.x = puddle.x;
      mesh.position.z = puddle.z;
      this.puddles.add(mesh);
    }
    const hiding = HIDING_DECOR[state.sock.hiddenAt];
    this.sock.position.x = hiding.sock.x;
    this.sock.position.z = hiding.sock.z;
    this.reaction = null;
  }

  sync(state: GameState, time: number): void {
    const playing = state.phase === 'playing';

    // Efter en genomsökning reagerar spelaren en kort stund: axelryckning eller strumpan i luften.
    for (const event of state.events) {
      if (event.type === 'searchedEmpty') this.reaction = { kind: 'shrug', since: time };
      if (event.type === 'sockFound') this.reaction = { kind: 'holdUp', since: time };
    }
    if (this.reaction && time - this.reaction.since >= REACTION_SECONDS) this.reaction = null;
    const reaction: Reaction | null = this.reaction
      ? { kind: this.reaction.kind, age: time - this.reaction.since }
      : null;

    const p = state.player;
    const frame = playerFrame(state, time, this.player.palette, reaction);
    this.player.group.visible = frame.visible;
    this.player.group.position.set(p.pos.x, 0, p.pos.z);
    this.player.group.rotation.y = p.facing;
    // Klädseln sätts före posen: i handduk hålls posen innanför handduken.
    this.player.setLook(frame.look);
    this.player.setPose(frame.pose);
    this.player.setCarry(frame.carry);

    // Trunkens lock står öppet medan spelaren packar.
    const packing = frame.activity.kind === 'packTrunk' ? frame.activity.progress : 0;
    openTrunk(this.trunk, smooth(Math.min(packing, 1 - packing) * 6));

    const c = state.chatty;
    this.chatty.group.position.set(c.pos.x, 0, c.pos.z);
    this.chatty.group.rotation.y = c.facing;
    if (playing && c.phase === 'talking') this.chatty.setPose(talkPose(time));
    else if (playing && c.moving) this.chatty.setPose(walkPose(time, false));
    else this.chatty.setPose(standPose(time + 1.3));

    this.seated.forEach((character, i) => character.setPose(sitPose(time, i)));

    const parentPhase = state.parent.phase;
    this.parent.group.visible = playing && (parentPhase === 'watching' || parentPhase === 'talking');
    this.parent.setPose(parentPhase === 'talking' ? talkPose(time) : standPose(time + 0.7));
    this.cone.visible = playing && parentPhase === 'watching';
    this.exclamation.visible = playing && parentPhase === 'warning';
    this.exclamation.position.y = 2.5 + Math.sin(time * 12) * 0.12;

    state.showers.booths.forEach((booth, i) => {
      const view = this.room.booths[i];
      const busy = booth.occupant !== 'none';
      view.lamp.material.color.setHex(busy ? LAMP_BUSY : LAMP_FREE);
      view.steam.visible = busy;
      view.steam.children.forEach((puff, j) => {
        puff.position.y = (puff.userData.baseY as number) + Math.sin(time * 2 + j * 1.7) * 0.12;
      });
      // Draperiet glider för när båset blir upptaget och undan när det blir ledigt.
      const wanted = busy ? 1 : CURTAIN_OPEN;
      view.curtain.scale.z += (wanted - view.curtain.scale.z) * 0.2;
      view.splash.visible = busy;
      view.splash.children.forEach((drop) => {
        drop.position.y = 2.25 + Math.abs(Math.sin(time * 7 + (drop.userData.phase as number))) * 0.3;
      });
      // Kallt vatten: spelarens bås skakar till och stänket blir blått.
      const cold = p.inBooth === i && state.showers.coldLeft > 0;
      view.splashMaterial.color.setHex(cold ? SPLASH_COLD : SPLASH_WARM);
      view.group.position.x = cold ? Math.sin(time * 45) * 0.025 : 0;
    });

    // Väggklockan går ett varv på en runda.
    const total = state.elapsed + state.timeLeft;
    this.room.clockHand.rotation.z = total > 0 ? (-state.elapsed / total) * Math.PI * 2 : 0;

    this.sock.visible = !state.sock.found;
    // Väskan och klubban står kvar tills spelaren bär dem.
    this.bag.visible = !frame.carry.bag;
    this.stick.visible = !frame.carry.bag;

    // Pilen göms vid dörren när det knackar eller föräldern står där: annars krockar den
    // med utropstecknet och förälderns huvud, och spelaren ska ändå inte gå dit just då.
    const target = guideTarget(state);
    this.arrow.visible = target !== null && !(target === DOOR && parentPhase !== 'away');
    if (target) {
      this.arrow.position.set(target.x, 2.1 + Math.sin(time * 5) * 0.18, target.z);
      this.arrow.rotation.y = time * 2;
    }
  }
}
```

- [ ] **Steg 8: Kör testerna**

Kör: `npx vitest run tests/characters.test.ts tests/view.test.ts`
Väntat: PASS, 28 + 29 tester.

Kör sedan: `npm test && npm run typecheck && npm run build`
Väntat: 433 tester gröna i 30 filer, typkontrollen ren, bygget klart.

- [ ] **Steg 9: Visa att testerna fångar fel**

Gör var och en av ändringarna nedan tillfälligt, kör `npm test`, se att minst ett test faller, och återställ med `git checkout -- <filen>`. Redovisa antalet fallna tester per ändring.

| Ändring | Fil | Faller i referensen |
|---|---|---|
| `this.player.group.visible = frame.visible;` → `= true;` | `src/render/view.ts` | 7 |
| `torso: TOWEL,` → `torso: skin,` (handduksläget) | `src/render/outfits.ts` | 11 |
| `thigh: BASE_LAYER,` → `thigh: skin,` | `src/render/outfits.ts` | 23 |
| `rig.applyPose(wearingTowel ? towelSafe(pose) : pose);` → `rig.applyPose(pose);` | `src/render/characters.ts` | 3 |

Kör `npm test` en sista gång efter återställningen. Väntat: 433 gröna.

- [ ] **Steg 10: Kör webbläsartesterna**

Kontrollera först att port 4173 är ledig (`pgrep -af "vite.js"` ska inte visa något).
Kör: `npm run e2e`
Väntat: 26 passed.

- [ ] **Steg 11: Commit**

```bash
git add src/render/rig.ts src/render/characters.ts src/render/view.ts tests/clothing.ts tests/characters.test.ts tests/view.test.ts
git commit -m "feat: rundade figurer med leder och animationer för varje aktivitet

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Uppgift 7: Genomgång i webbläsare och dokumentation

**Filer:**
- Ändra: `README.md`

- [ ] **Steg 1: Titta på spelet**

Bygg och starta en förhandsvisning på port 4180 enligt arbetssättet överst. Ta skärmbilder med Playwright (`require('playwright')`, `chromium.launch()` utan argument; `scripts/screenshot.mjs` visar hur) och titta själv på dem med Read-verktyget. Lägen ställs upp genom att ändra `window.__game.state` från `page.evaluate`; sätt `state.phase = 'menu'` efter start för att frysa simuleringen medan bilden tas. Minst:

1. Hela rummet i 1280×720, 1024×768 och 390×844 (det sista med `hasTouch: true, isMobile: true`).
2. Spelaren i vart och ett av de fyra klädlägena, framifrån och från sidan.
3. Varje aktivitet vid framsteg 0,3 och 0,7: sätt `state.action = { key, label: '', progress, duration: 1 }` med nycklarna `task:undress:-`, `task:packTrunk:-`, `task:towel:-`, `task:dry:-`, `task:dress:-`, `task:grabBag:-` och `search:2`, och de uppgifter som ska vara klara före (se `tests/activity.test.ts`).
4. Halkning i handduk (`stunKind: 'slip'`, `stunLeft: 0.8`) från två håll.
5. Spelaren i ett bås (`inBooth: 1`): spelaren ska inte synas, draperiet ska vara fördraget.

För varje bild: syns något som ser naket ut, något som sticker genom en vägg eller bänk, eller något som skymmer ett gömställe? Rapportera i så fall med bildens namn i stället för att rätta på egen hand. Påstå inget om en bild du inte har öppnat. Stoppa servern.

- [ ] **Steg 2: Uppdatera README**

Lägg till som ett eget stycke sist under rubriken `## Så är koden uppdelad`, efter punktlistan:

```markdown
Figurerna byggs i kod av rundade delar som hänger i leder (`src/render/rig.ts`). Poser
(`poses.ts`), klädsel (`outfits.ts`) och valet av aktivitet (`activity.ts`) är rena funktioner
som testas utan webbläsare. Figurerna är alltid påklädda: testerna i `tests/clothing.ts`
granskar det som faktiskt ritas, också bildruta för bildruta genom hela botspelade rundor.
```

- [ ] **Steg 3: Kör allt en sista gång**

Kör: `npm test && npm run typecheck && npm run build && npm run e2e`
Väntat: 433 enhetstester, typkontrollen ren, bygget klart, 26 webbläsartester.

- [ ] **Steg 4: Commit**

```bash
git add README.md
git commit -m "docs: beskriv de rundade figurerna och hur klädseln testas

Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA"
```

---

## Kvar för en människa

- Provspela: känns animationerna tydliga, och hinner man se vad figuren gör?
- Riktig telefon och Firefox/Safari: allt ovan är bara kontrollerat i Chromium.
