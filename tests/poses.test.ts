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
  TOWEL_MIN_BODY_Y,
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
    // Det gäller också reaktionerna efter en genomsökning: letandet slutar i stående.
    for (const kind of ACTIVITY_KINDS) {
      expect(difference(activityPose(kind, 0, 1.23), pose()), kind).toBeLessThan(0.02);
    }
  });

  it('reaktionen tar vid där letandet slutar, utan ryck', () => {
    for (const kind of ['shrug', 'holdUp'] as const) {
      const step = difference(activityPose('search', 1, 1.23), activityPose(kind, 0, 1.23));
      expect(step, kind).toBeLessThan(0.02);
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

describe('klä på sig följer momentets tre rader', () => {
  const steps = (from: number, to: number): number[] => {
    const result: number[] = [];
    for (let p = from + 0.02; p < to - 0.01; p += 0.02) result.push(p);
    return result;
  };
  const dress = (p: number, time = 0.3): Pose => activityPose('dress', p, time);
  const legUp = (p: Pose): boolean => Math.max(p.hipL, p.hipR) > 0.5;
  const armsUp = (p: Pose): boolean => Math.min(p.shoulderL, p.shoulderR) > 2;
  const bentDown = (p: Pose): boolean => p.lean > 0.6 && p.bodyY < -0.1;

  it('byxorna dras på under första tredjedelen: ett ben i taget lyfts, och bara där', () => {
    const first = steps(0, 1 / 3).map((p) => dress(p));
    expect(first.some((p) => p.hipL > 0.8)).toBe(true);
    expect(first.some((p) => p.hipR > 0.8)).toBe(true);
    for (const p of steps(1 / 3, 1)) expect(legUp(dress(p)), p.toFixed(2)).toBe(false);
  });

  it('tröjan dras på under andra tredjedelen: armarna rakt upp, och bara där', () => {
    expect(steps(1 / 3, 2 / 3).some((p) => armsUp(dress(p)))).toBe(true);
    for (const p of [...steps(0, 1 / 3), ...steps(2 / 3, 1)]) {
      expect(armsUp(dress(p)), p.toFixed(2)).toBe(false);
    }
  });

  it('skorna knyts under sista tredjedelen: djupt framåtböjd, och bara där', () => {
    expect(steps(2 / 3, 1).some((p) => bentDown(dress(p)))).toBe(true);
    for (const p of steps(0, 2 / 3)) expect(bentDown(dress(p)), p.toFixed(2)).toBe(false);
  });

  it('hoppar på ett ben under första tredjedelen och står stadigt sedan', () => {
    // Hoppet följer tiden: samma framsteg vid två tidpunkter ger olika höjd.
    const hop = (p: number): number => Math.abs(dress(p, 0.05).bodyY - dress(p, 0.17).bodyY);
    expect(hop(1 / 6)).toBeGreaterThan(0.02);
    for (const p of [1 / 3, 0.4, 0.5, 2 / 3, 0.8, 0.95, 1]) expect(hop(p), p.toFixed(2)).toBe(0);
    expect(hop(0)).toBe(0);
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
    const calm = pose({ hipL: 0.1, lean: 0.05, bodyY: -0.05 });
    expect(towelSafe(calm)).toEqual(calm);
  });

  it('låter inte figuren sjunka ned i golvet, men väl lyfta från det', () => {
    expect(towelSafe(pose({ bodyY: -0.32 })).bodyY).toBe(TOWEL_MIN_BODY_Y);
    expect(TOWEL_MIN_BODY_Y).toBe(-0.1);
    expect(towelSafe(pose({ bodyY: TOWEL_MIN_BODY_Y })).bodyY).toBe(TOWEL_MIN_BODY_Y);
    // Uppåt är det fritt: halkningen lyfter kroppen när den ligger på rygg.
    expect(towelSafe(pose({ bodyY: 0.2 })).bodyY).toBe(0.2);
  });

  it('ingen pose i handduk hukar djupare än gränsen', () => {
    for (const [name, p] of samples()) {
      expect(towelSafe(p).bodyY, name).toBeGreaterThanOrEqual(TOWEL_MIN_BODY_Y);
    }
    // Letandet hukar djupast, och är skälet till gränsen.
    expect(activityPose('search', 0.5, 0).bodyY).toBeLessThan(TOWEL_MIN_BODY_Y);
  });
});
