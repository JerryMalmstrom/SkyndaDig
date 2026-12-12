import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { activityOf, playerFrame, REACTION_SECONDS } from '../src/render/activity';
import {
  CORE_PARTS,
  DRESS_STEPS,
  isCoreClothed,
  lookFor,
  SKIN,
  TOWEL,
  type Palette,
} from '../src/render/outfits';
import { NUDGE_SECONDS, POSE_KEYS, type Nudge, type Pose } from '../src/render/poses';
import { Game, type GameState } from '../src/sim/game';
import { outfitOf, type TaskId } from '../src/sim/tasks';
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
  state.action = { key, label: '', progress: progress * 4, duration: 4, mini: null };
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
    state.action = { key: 'task:undress:-', label: '', progress: 9, duration: 4, mini: null };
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

describe('reaktionen och gången', () => {
  const HOLD_UP = { kind: 'holdUp', age: REACTION_SECONDS * 0.5 } as const;

  it('en reaktion visas inte medan spelaren rör sig: då går gångposen före', () => {
    const state = newState();
    const still = playerFrame(state, 0.1, PALETTE, HOLD_UP);
    expect(still.activity.kind).toBe('holdUp');
    expect(still.pose.shoulderR).toBeGreaterThan(2);
    expect(still.carry.sock).toBe(true);

    state.player.moving = true;
    for (const running of [false, true]) {
      state.player.running = running;
      const moving = playerFrame(state, 0.1, PALETTE, HOLD_UP);
      expect(activityOf(state, HOLD_UP).kind).toBe('none');
      expect(moving.pose).toEqual(playerFrame(state, 0.1, PALETTE).pose);
      expect(Math.abs(moving.pose.hipL)).toBeGreaterThan(0.2);
      // Strumpan hålls bara upp tillsammans med posen som håller upp den.
      expect(moving.carry.sock).toBe(false);
    }
    const shrug = { kind: 'shrug', age: 0.3 } as const;
    expect(playerFrame(state, 0.1, PALETTE, shrug).pose).toEqual(playerFrame(state, 0.1, PALETTE).pose);
  });

  it('reaktionen kommer tillbaka om spelaren stannar innan den är över', () => {
    const state = newState();
    state.player.moving = true;
    expect(activityOf(state, HOLD_UP).kind).toBe('none');
    state.player.moving = false;
    expect(activityOf(state, HOLD_UP).kind).toBe('holdUp');
  });

  it('efter rundans slut går ingen: då visas reaktionen även om spelaren var i rörelse', () => {
    const state = newState();
    state.player.moving = true;
    state.phase = 'won';
    expect(activityOf(state, HOLD_UP).kind).toBe('holdUp');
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
  // syns inte i något bås. Rundorna spelas både utan och med handduk: handduken är frivillig,
  // så utan den varianten kommer klädläget `towel` aldrig med.
  describe.each([
    { variant: 'utan handduk', fetchTowel: false },
    { variant: 'med handduk', fetchTowel: true },
  ])('en hel runda $variant', ({ fetchTowel }) => {
    it.each([1, 2, 3, 4, 5, 6])('är påklädd i varje bildruta (frö %i)', (seed) => {
      let frames = 0;
      let towelFrames = 0;
      let towelShown = 0;
      let slipsInTowel = 0;
      const kinds = new Set<string>();
      playRound(
        seed,
        1 / 30,
        (state) => {
          const frame = playerFrame(state, state.elapsed, PALETTE);
          frames++;
          kinds.add(frame.activity.kind);
          expect(isCoreClothed(frame.look, PALETTE.skin), `bild ${frames}`).toBe(true);
          expect(frame.visible, `bild ${frames}`).toBe(state.player.inBooth === null);
          // Handduksvit kärna utan handduk vore en naken figur i vitt.
          const towelWhite = CORE_PARTS.some((part) => frame.look.colors[part] === TOWEL);
          expect(towelWhite && !frame.look.show.towel, `bild ${frames}`).toBe(false);
          if (frame.look.show.towel) towelShown++;
          if (outfitOf(state.tasks) === 'towel') {
            towelFrames++;
            if (state.player.stunKind === 'slip') slipsInTowel++;
            // I klädläget sitter handduken på, utom i slutet av påklädningen när tröjan är på.
            const dressedOver = frame.activity.kind === 'dress' && frame.activity.progress >= DRESS_STEPS.hoodie;
            expect(frame.look.show.towel, `bild ${frames}`).toBe(!dressedOver);
          }
        },
        { fetchTowel },
      );
      expect(frames).toBeGreaterThan(300);
      // Rundan gick igenom ombytena, inte bara stod still.
      for (const kind of ['undress', 'packTrunk', 'dress', 'grabBag', 'search']) {
        expect(kinds, kind).toContain(kind);
      }
      if (fetchTowel) {
        // Varianten gick verkligen igenom handduksläget, och torkade sig med handduken.
        expect(towelFrames).toBeGreaterThan(300);
        expect(towelShown).toBeGreaterThan(300);
        expect(kinds).toContain('towel');
        expect(kinds).toContain('dryWithTowel');
        expect(kinds).not.toContain('dryWithoutTowel');
      } else {
        expect(towelFrames).toBe(0);
        expect(towelShown).toBe(0);
        expect(kinds).toContain('dryWithoutTowel');
        expect(slipsInTowel).toBe(0);
      }
    });
  });

  it('rundorna med handduk innehåller halkningar i handduk', () => {
    // Boten väjer inte för pölarna. Minst en av rundorna ovan ska ha halkat i handduk.
    let slipsInTowel = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      playRound(
        seed,
        1 / 30,
        (state) => {
          if (outfitOf(state.tasks) === 'towel' && state.player.stunKind === 'slip') slipsInTowel++;
        },
        { fetchTowel: true },
      );
    }
    expect(slipsInTowel).toBeGreaterThan(100);
  });
});

describe('rycken för trycken', () => {
  const NONE: Nudge = { step: null, stepSide: 1, hit: null, miss: null };
  const MID = NUDGE_SECONDS / 2;
  const differs = (a: Pose, b: Pose): boolean => POSE_KEYS.some((key) => Math.abs(a[key] - b[key]) > 0.03);

  it('ett tryck ger en annan pose än utan, och skillnaden är borta efter 0,25 s', () => {
    const state = newState();
    doing(state, 'task:undress:-', 0.4);
    const plain = playerFrame(state, 1, PALETTE);
    const stepped = playerFrame(state, 1, PALETTE, null, { ...NONE, step: MID });
    expect(differs(stepped.pose, plain.pose)).toBe(true);
    expect(playerFrame(state, 1, PALETTE, null, { ...NONE, step: 0.25 }).pose).toEqual(plain.pose);
    // Rycket är ett tillägg: aktiviteten, klädseln och det figuren bär är desamma.
    expect(stepped.activity).toEqual(plain.activity);
    expect(stepped.look).toEqual(plain.look);
    expect(stepped.carry).toEqual(plain.carry);
  });

  it('en träff i pricka ger en nedåtrörelse', () => {
    const state = newState(['undress']);
    doing(state, 'task:packTrunk:-', 0.5);
    const plain = playerFrame(state, 1, PALETTE);
    const hit = playerFrame(state, 1, PALETTE, null, { ...NONE, hit: MID });
    expect(hit.pose.bodyY).toBeLessThan(plain.pose.bodyY - 0.02);
  });

  it('nedåtrörelsen hör till pricka: en klar rad i klä på sig ger bara rycket för trycket', () => {
    const state = newState(['undress', 'packTrunk', 'towel', 'shower', 'dry']);
    doing(state, 'task:dress:-', 0.5);
    const hit = playerFrame(state, 1, PALETTE, null, { ...NONE, hit: MID });
    expect(hit.pose).toEqual(playerFrame(state, 1, PALETTE).pose);
    const both = playerFrame(state, 1, PALETTE, null, { ...NONE, step: MID, hit: MID });
    expect(both.pose).toEqual(playerFrame(state, 1, PALETTE, null, { ...NONE, step: MID }).pose);
  });

  it('en miss ger en huvudskakning som klingar av', () => {
    const state = newState(['undress', 'packTrunk', 'towel', 'shower', 'dry']);
    doing(state, 'task:dress:-', 0.5);
    const plain = playerFrame(state, 1, PALETTE);
    const yaw = (age: number): number =>
      playerFrame(state, 1, PALETTE, null, { ...NONE, miss: age }).pose.headYaw - plain.pose.headYaw;
    expect(Math.abs(yaw(NUDGE_SECONDS / 4))).toBeGreaterThan(0.1);
    expect(Math.abs(yaw(NUDGE_SECONDS * 0.95))).toBeLessThan(0.03);
    expect(yaw(0.25)).toBe(0);
  });

  it('rycken visas bara ovanpå en aktivitet: inte när spelaren står, går, halkar eller är påkommen', () => {
    const all: Nudge = { step: MID, stepSide: 1, hit: MID, miss: NUDGE_SECONDS / 4 };
    const state = newState();
    expect(playerFrame(state, 1, PALETTE, null, all).pose).toEqual(playerFrame(state, 1, PALETTE).pose);
    state.player.moving = true;
    expect(playerFrame(state, 1, PALETTE, null, all).pose).toEqual(playerFrame(state, 1, PALETTE).pose);
    state.player.moving = false;
    doing(state, 'task:undress:-', 0.4);
    for (const kind of ['slip', 'talk'] as const) {
      state.player.stunKind = kind;
      state.player.stunLeft = 0.7;
      expect(playerFrame(state, 1, PALETTE, null, all).pose, kind).toEqual(playerFrame(state, 1, PALETTE).pose);
    }
  });

  it('i duschen visas inget: spelaren ritas inte, och posen är densamma med och utan ryck', () => {
    const state = newState(['undress', 'packTrunk']);
    doing(state, 'task:shower:1', 0.5);
    state.player.inBooth = 1;
    const all: Nudge = { step: MID, stepSide: 1, hit: MID, miss: NUDGE_SECONDS / 4 };
    const frame = playerFrame(state, 1, PALETTE, null, all);
    expect(frame.visible).toBe(false);
    expect(frame.pose).toEqual(playerFrame(state, 1, PALETTE).pose);
  });
});
