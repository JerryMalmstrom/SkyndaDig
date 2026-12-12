import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game, findAction, type GameEvent } from '../src/sim/game';
import { guideHint, guideTarget } from '../src/sim/guide';
import {
  BAG,
  BOOTH_STATIONS,
  DOOR,
  HIDING_SPOTS,
  PLAYER_START,
  SPOT,
  TRUNK,
} from '../src/sim/layout';
import { isBoothFree } from '../src/sim/obstacles/showers';
import { NO_INPUT, type Vec2 } from '../src/sim/types';

const DT = 1 / 60;

/** Startar en runda och tar bort alla slumpade hinder så att testet styr själv. */
function calmGame(): Game {
  const game = new Game();
  game.start(1);
  const s = game.state;
  s.puddles.puddles = [];
  s.parent.schedule = [];
  s.chatty.schedule = [];
  s.showers.coldPlanned = false;
  for (const booth of s.showers.booths) {
    booth.occupant = 'none';
    booth.busyLeft = 0;
    booth.freeFor = 0;
    booth.takeIn = Infinity; // ingen lagkamrat tar båset förrän testet själv bestämmer det
  }
  s.sock.found = true;
  return game;
}

function step(game: Game, seconds: number, action: boolean): GameEvent[] {
  const events: GameEvent[] = [];
  const frames = Math.ceil(seconds / DT) + 2;
  for (let i = 0; i < frames; i++) {
    game.update(DT, { moveX: 0, moveZ: 0, action });
    events.push(...game.state.events);
  }
  return events;
}

const hold = (game: Game, seconds: number): GameEvent[] => step(game, seconds, true);
const idle = (game: Game, seconds: number): GameEvent[] => step(game, seconds, false);

function walkTo(game: Game, target: Vec2, careful = false): void {
  const strength = careful ? 0.5 : 1;
  for (let i = 0; i < 3000; i++) {
    const p = game.state.player.pos;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15 || game.state.phase !== 'playing') return;
    game.update(DT, { moveX: (dx / d) * strength, moveZ: (dz / d) * strength, action: false });
  }
  throw new Error(`walkTo: kom aldrig fram till ${JSON.stringify(target)}`);
}

function doneUntilDressed(game: Game): void {
  const t = game.state.tasks;
  t.undress = t.packTrunk = t.shower = t.dry = t.dress = t.grabBag = true;
}

describe('Game: start och klocka', () => {
  it('står i menyn tills rundan startas', () => {
    const game = new Game();
    game.update(1, NO_INPUT);
    expect(game.state.phase).toBe('menu');
    expect(game.state.timeLeft).toBe(CONFIG.roundSeconds);
  });

  it('start ger en ny runda och en started-händelse', () => {
    const game = new Game();
    game.start(7);
    expect(game.state.phase).toBe('playing');
    expect(game.state.seed).toBe(7);
    expect(game.state.events).toEqual([{ type: 'started' }]);
  });

  it('samma frö ger samma hinder', () => {
    const a = new Game();
    const b = new Game();
    a.start(42);
    b.start(42);
    expect(a.state.puddles).toEqual(b.state.puddles);
    expect(a.state.parent.schedule).toEqual(b.state.parent.schedule);
    expect(a.state.sock.hiddenAt).toBe(b.state.sock.hiddenAt);
    // Båsens slumpgeneratorer är funktioner och jämförs genom vad de ger.
    const plain = (game: Game): unknown => ({
      ...game.state.showers,
      booths: game.state.showers.booths.map(({ rng, ...rest }) => ({ ...rest, next: rng.next() })),
    });
    expect(plain(a)).toEqual(plain(b));
  });

  it('begränsar långa bilder till maxDt', () => {
    const game = calmGame();
    game.update(5, NO_INPUT);
    expect(game.state.timeLeft).toBeCloseTo(CONFIG.roundSeconds - CONFIG.maxDt);
  });

  it('tål skräpvärden som dt utan att tillståndet förstörs', () => {
    const game = calmGame();
    const s = game.state;
    for (const bad of [Number.NaN, -1, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]) {
      game.update(bad, { moveX: 1, moveZ: 0, action: true });
      expect(s.timeLeft).toBe(CONFIG.roundSeconds);
      expect(s.elapsed).toBe(0);
      expect(s.player.pos).toEqual(PLAYER_START);
      expect(s.action.progress).toBe(0);
    }
    game.update(DT, NO_INPUT);
    expect(s.timeLeft).toBeCloseTo(CONFIG.roundSeconds - DT);
    expect(s.elapsed).toBeCloseTo(DT);
  });

  it('förlorar när tiden tar slut', () => {
    const game = calmGame();
    const events = idle(game, CONFIG.roundSeconds + 1);
    expect(game.state.phase).toBe('lost');
    expect(events.filter((e) => e.type === 'lost')).toHaveLength(1);
    expect(game.stats().won).toBe(false);
  });
});

describe('Game: rundans längd', () => {
  it('en runda är så lång som CONFIG säger om inget annat anges', () => {
    const game = new Game();
    game.start(1);
    expect(game.state.timeLeft).toBe(CONFIG.roundSeconds);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -5])(
    'start faller tillbaka på den vanliga längden för skräpvärdet %f',
    (bad) => {
      const game = new Game();
      game.start(1, bad);
      expect(game.state.phase).toBe('playing');
      expect(game.state.timeLeft).toBe(CONFIG.roundSeconds);
      // Rundan tar slut som vanligt.
      idle(game, CONFIG.roundSeconds + 1);
      expect(game.state.phase).toBe('lost');
    },
  );

  it('start kan få en egen längd, och då tar tiden slut efter så många sekunder', () => {
    const game = new Game();
    game.start(1, 10);
    expect(game.state.timeLeft).toBe(10);
    expect(game.state.phase).toBe('playing');

    for (let i = 0; i < 9 * 60; i++) game.update(DT, NO_INPUT);
    expect(game.state.phase).toBe('playing');
    for (let i = 0; i < 2 * 60; i++) game.update(DT, NO_INPUT);
    expect(game.state.phase).toBe('lost');
  });

  it('längden påverkar inte hindren: samma frö ger samma runda', () => {
    const short = new Game();
    const normal = new Game();
    short.start(42, 10);
    normal.start(42);
    expect(short.state.puddles).toEqual(normal.state.puddles);
    expect(short.state.parent.schedule).toEqual(normal.state.parent.schedule);
    expect(short.state.sock.hiddenAt).toBe(normal.state.sock.hiddenAt);
  });
});

describe('Game: uppgifter', () => {
  it('en lugn runda går att vinna från start till dörr', () => {
    const game = calmGame();
    hold(game, CONFIG.tasks.undress);
    expect(game.state.tasks.undress).toBe(true);

    walkTo(game, TRUNK);
    hold(game, CONFIG.tasks.packTrunk);
    expect(game.state.tasks.packTrunk).toBe(true);

    walkTo(game, BAG);
    hold(game, CONFIG.tasks.towel);
    expect(game.state.tasks.towel).toBe(true);

    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, BOOTH_STATIONS[2]);
    hold(game, CONFIG.tasks.shower);
    expect(game.state.tasks.shower).toBe(true);
    expect(game.state.player.inBooth).toBeNull();

    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, SPOT);
    hold(game, CONFIG.tasks.dryWithTowel);
    expect(game.state.tasks.dry).toBe(true);
    hold(game, CONFIG.tasks.dress);
    expect(game.state.tasks.dress).toBe(true);
    hold(game, CONFIG.tasks.grabBag);
    expect(game.state.tasks.grabBag).toBe(true);

    walkTo(game, DOOR);
    expect(game.state.phase).toBe('won');
    expect(game.state.tasks.exit).toBe(true);

    const stats = game.stats();
    expect(stats).toMatchObject({ won: true, usedTowel: true, slips: 0, parentCaught: 0 });
    expect(stats.timeLeft).toBeGreaterThan(40);
  });

  it('släpper man knappen nollställs förloppet', () => {
    const game = calmGame();
    hold(game, 2);
    expect(game.state.action.progress).toBeGreaterThan(1.9);
    expect(game.state.action.label).toBe('Ta av utrustningen');
    game.update(DT, NO_INPUT);
    expect(game.state.action.progress).toBe(0);
    expect(game.state.action.key).toBeNull();
    expect(game.state.tasks.undress).toBe(false);
  });

  it('det går inte att göra något för långt från platsen', () => {
    const game = calmGame();
    game.state.player.pos = { x: -5, z: 0 };
    expect(findAction(game.state)).toBeNull();
    hold(game, 5);
    expect(game.state.tasks.undress).toBe(false);
  });

  it('utan handduk tar det längre tid att torka sig', () => {
    const game = calmGame();
    const t = game.state.tasks;
    t.undress = t.packTrunk = t.shower = true;
    game.state.player.pos = { ...SPOT };
    hold(game, CONFIG.tasks.dryWithTowel);
    expect(t.dry).toBe(false);
    hold(game, CONFIG.tasks.dryWithoutTowel - CONFIG.tasks.dryWithTowel);
    expect(t.dry).toBe(true);
  });

  it('det går inte att vinna utan att stå vid dörren', () => {
    const game = calmGame();
    const s = game.state;
    doneUntilDressed(game);
    s.player.pos = { ...SPOT };
    idle(game, 1);
    expect(s.phase).toBe('playing');
    expect(s.tasks.exit).toBe(false);

    s.player.pos = { x: DOOR.x + CONFIG.player.exitRange + 0.1, z: DOOR.z };
    idle(game, 0.5);
    expect(s.phase).toBe('playing');

    s.player.pos = { x: DOOR.x + CONFIG.player.exitRange - 0.1, z: DOOR.z };
    game.update(DT, NO_INPUT);
    expect(s.phase).toBe('won');
    expect(s.tasks.exit).toBe(true);
  });

  it('den som blir påkommen får börja om med det hen höll på med', () => {
    const game = calmGame();
    const s = game.state;
    hold(game, 2);
    expect(s.action.progress).toBeGreaterThan(1.9);

    // Föräldern står plötsligt i dörren och ser spelaren.
    s.parent.phase = 'watching';
    s.parent.phaseLeft = CONFIG.parent.stay;
    game.update(DT, { moveX: 0, moveZ: 0, action: true });
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.action.key).toBeNull();
    expect(s.action.progress).toBe(0);

    // Knappen hålls in hela tiden, men inget händer förrän föräldern har pratat klart.
    hold(game, CONFIG.parent.stun - 0.5);
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.action.progress).toBe(0);

    hold(game, 1);
    expect(s.player.stunLeft).toBe(0);
    expect(s.action.progress).toBeGreaterThan(0);
    expect(s.action.progress).toBeLessThan(1);
    expect(s.tasks.undress).toBe(false);

    hold(game, CONFIG.tasks.undress);
    expect(s.tasks.undress).toBe(true);
  });

  it('det går inte att vinna utan väska och klubba', () => {
    const game = calmGame();
    game.state.player.pos = { ...DOOR };
    idle(game, 1);
    expect(game.state.phase).toBe('playing');
  });
});

describe('Game: strumpan', () => {
  it('det går inte att klä på sig förrän strumpan är hittad', () => {
    const game = calmGame();
    const s = game.state;
    s.sock.found = false;
    s.sock.hiddenAt = 0;
    s.tasks.undress = s.tasks.packTrunk = s.tasks.shower = s.tasks.dry = true;
    s.player.pos = { ...SPOT };
    hold(game, CONFIG.tasks.dress + 1);
    expect(s.tasks.dress).toBe(false);
    expect(guideTarget(s)).toBeNull();
    expect(guideHint(s)).toContain('strumpa');

    s.sock.found = true;
    hold(game, CONFIG.tasks.dress);
    expect(s.tasks.dress).toBe(true);
  });

  it('rätt gömställe ger strumpan, fel ställe ger en kommentar', () => {
    const game = calmGame();
    const s = game.state;
    s.sock.found = false;
    s.sock.hiddenAt = 3;

    s.player.pos = { ...HIDING_SPOTS[0].pos };
    const wrong = hold(game, CONFIG.sock.searchSeconds);
    expect(wrong).toContainEqual({ type: 'searchedEmpty', line: HIDING_SPOTS[0].emptyLine });
    expect(s.sock.found).toBe(false);

    s.player.pos = { ...HIDING_SPOTS[3].pos };
    const right = hold(game, CONFIG.sock.searchSeconds);
    expect(right).toContainEqual({ type: 'sockFound' });
    expect(s.sock.found).toBe(true);
  });
});

describe('Game: halt golv', () => {
  it('den som springer genom en pöl halkar en gång', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 2, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    walkTo(game, { x: 3.4, z: 0 });
    expect(s.slips).toBe(1);
    expect(game.stats().slips).toBe(1);
  });

  it('den som går försiktigt halkar inte', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 2, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    walkTo(game, { x: 3.4, z: 0 }, true);
    expect(s.slips).toBe(0);
  });

  it('den som halkar ligger still en stund', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 1, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    let events: GameEvent[] = [];
    for (let i = 0; i < 30 && s.slips === 0; i++) {
      game.update(DT, { moveX: 1, moveZ: 0, action: false });
      events = game.state.events;
    }
    expect(events).toContainEqual({ type: 'slipped' });
    expect(s.player.stunKind).toBe('slip');
    const x = s.player.pos.x;
    game.update(DT, { moveX: 1, moveZ: 0, action: false });
    expect(s.player.pos.x).toBe(x);
  });
});

describe('Game: föräldern', () => {
  it('fångar spelaren mitt i rummet', () => {
    const game = calmGame();
    const s = game.state;
    s.parent.schedule = [1];
    s.player.pos = { x: 0, z: 0 };
    const events = idle(game, 1 + CONFIG.parent.warning + 0.5);
    expect(events).toContainEqual({ type: 'parentKnock' });
    expect(events.some((e) => e.type === 'caught' && e.by === 'parent')).toBe(true);
    expect(s.parentCaught).toBe(1);
    expect(s.player.stunKind).toBe('talk');
  });

  it('tar inte spelaren under knackvarningen, först när hen står i dörren', () => {
    const game = calmGame();
    const s = game.state;
    s.parent.schedule = [0.5];
    s.player.pos = { x: 0, z: 0 };

    const early = idle(game, 0.5 + CONFIG.parent.warning - 0.3);
    expect(early).toContainEqual({ type: 'parentKnock' });
    expect(early.some((e) => e.type === 'caught')).toBe(false);
    expect(s.parent.phase).toBe('warning');
    expect(s.parentCaught).toBe(0);
    expect(s.player.stunLeft).toBe(0);

    const late = idle(game, 0.5);
    expect(late.some((e) => e.type === 'caught' && e.by === 'parent')).toBe(true);
    expect(s.parentCaught).toBe(1);
  });

  it('ser inte spelaren i duschdelen', () => {
    const game = calmGame();
    const s = game.state;
    s.parent.schedule = [1];
    s.player.pos = { x: 5, z: 3 };
    idle(game, 15);
    expect(s.parentCaught).toBe(0);
    expect(s.parent.phase).toBe('away');
  });

  it('blockerar dörren tills hen har gått', () => {
    const game = calmGame();
    const s = game.state;
    doneUntilDressed(game);
    s.parent.phase = 'watching';
    s.parent.phaseLeft = CONFIG.parent.stay;
    s.player.pos = { ...DOOR };

    game.update(DT, NO_INPUT);
    expect(s.phase).toBe('playing');
    expect(guideHint(s)).toContain('dörren');

    idle(game, CONFIG.parent.stun + 0.5);
    expect(s.phase).toBe('won');
    expect(s.parentCaught).toBe(1);
  });
});

describe('Game: pratglad lagkamrat', () => {
  it('fångar spelaren som står kvar', () => {
    const game = calmGame();
    const s = game.state;
    s.chatty.schedule = [0.5];
    s.player.pos = { x: -3, z: 2 };
    const events = idle(game, 3);
    expect(events.some((e) => e.type === 'caught' && e.by === 'chatty')).toBe(true);
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.parentCaught).toBe(0);
  });
});

describe('Game: duscharna', () => {
  function readyToShower(): Game {
    const game = calmGame();
    game.state.tasks.undress = true;
    game.state.tasks.packTrunk = true;
    game.state.player.pos = { ...BOOTH_STATIONS[2] };
    return game;
  }

  it('ett upptaget bås går inte att använda', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.booths[2].occupant = 'npc';
    s.showers.booths[2].busyLeft = 100;
    hold(game, CONFIG.tasks.shower + 1);
    expect(s.tasks.shower).toBe(false);
    expect(s.player.inBooth).toBeNull();
  });

  it('spelaren står i båset medan hen duschar och lämnar det om knappen släpps', () => {
    const game = readyToShower();
    const s = game.state;
    hold(game, 1);
    expect(s.player.inBooth).toBe(2);
    expect(s.showers.booths[2].occupant).toBe('player');

    game.update(DT, { moveX: 1, moveZ: 0, action: true });
    expect(s.player.pos).toEqual(BOOTH_STATIONS[2]);

    game.update(DT, NO_INPUT);
    expect(s.player.inBooth).toBeNull();
    expect(s.showers.booths[2].occupant).toBe('none');
    expect(s.tasks.shower).toBe(false);
  });

  it('fortsätter duscha i sitt bås även om ett närmare bås blir ledigt', () => {
    const game = readyToShower();
    const s = game.state;
    // Spelaren står närmast bås 0, men det är upptaget, så hen tar bås 1.
    s.player.pos = { x: BOOTH_STATIONS[0].x, z: -2.6 };
    s.showers.booths[0].occupant = 'npc';
    s.showers.booths[0].busyLeft = 1.5;
    hold(game, 1);
    expect(s.player.inBooth).toBe(1);
    const before = s.action.progress;
    expect(before).toBeGreaterThan(0.9);

    hold(game, 1); // under tiden blir bås 0 ledigt
    expect(isBoothFree(s.showers, 0)).toBe(true);
    expect(s.player.inBooth).toBe(1);
    expect(s.showers.booths[1].occupant).toBe('player');
    expect(s.action.progress).toBeGreaterThan(before + 0.9);
    expect(findAction(s)).toMatchObject({ kind: 'task', task: 'shower', booth: 1 });
  });

  it('lagkamraterna duschar klart och tar lediga bås medan rundan pågår', () => {
    const game = calmGame();
    const s = game.state;
    s.showers.booths[0].occupant = 'npc';
    s.showers.booths[0].busyLeft = 1;
    s.showers.booths[1].takeIn = 2;

    idle(game, 0.5);
    expect(s.showers.booths[0].occupant).toBe('npc');
    expect(isBoothFree(s.showers, 1)).toBe(true);

    idle(game, 1);
    expect(isBoothFree(s.showers, 0)).toBe(true);
    expect(isBoothFree(s.showers, 1)).toBe(true);

    idle(game, 1);
    expect(s.showers.booths[1].occupant).toBe('npc');
    expect(s.showers.booths[1].busyLeft).toBeGreaterThan(0);
    expect(isBoothFree(s.showers, 2)).toBe(true);
  });

  it('det går inte att duscha innan trunken är packad', () => {
    const game = readyToShower();
    game.state.tasks.packTrunk = false;
    hold(game, CONFIG.tasks.shower + 1);
    expect(game.state.tasks.shower).toBe(false);
  });

  it('kallt vatten förlänger duschen', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.coldPlanned = true;
    s.showers.coldAt = 0.5;
    const events = hold(game, CONFIG.tasks.shower);
    expect(events).toContainEqual({ type: 'coldWater' });
    expect(s.tasks.shower).toBe(false);
    hold(game, CONFIG.showers.coldPause);
    expect(s.tasks.shower).toBe(true);
  });
});

describe('Game: samma frö oavsett bildfrekvens', () => {
  const SECONDS = 60;
  const TOLERANCE = 0.05;

  interface Stamp {
    t: number;
    what: string;
  }

  interface Trace {
    /** Per bås: när det bytte läge och till vad. */
    booths: Stamp[][];
    knocks: Stamp[];
    parentCatches: Stamp[];
    chattyCatches: Stamp[];
    /** Bås-beläggningen vid varje hel sekund. */
    perSecond: string[][];
  }

  /** Kör en runda utan inmatning och antecknar vad hindren gör och när. */
  function trace(seed: number, fps: number): Trace {
    const game = new Game();
    game.start(seed);
    const s = game.state;
    const result: Trace = {
      booths: s.showers.booths.map(() => []),
      knocks: [],
      parentCatches: [],
      chattyCatches: [],
      perSecond: [],
    };
    for (let i = 1; i <= fps * SECONDS; i++) {
      const before = s.showers.booths.map((b) => b.occupant);
      game.update(1 / fps, NO_INPUT);
      const t = i / fps;
      s.showers.booths.forEach((b, j) => {
        if (b.occupant !== before[j]) result.booths[j].push({ t, what: b.occupant });
      });
      for (const event of s.events) {
        if (event.type === 'parentKnock') result.knocks.push({ t, what: 'knock' });
        if (event.type === 'caught') {
          const list = event.by === 'parent' ? result.parentCatches : result.chattyCatches;
          list.push({ t, what: event.line });
        }
      }
      if (i % fps === 0) result.perSecond.push(s.showers.booths.map((b) => b.occupant));
    }
    expect(s.phase).toBe('playing');
    return result;
  }

  function expectSameStamps(actual: Stamp[], expected: Stamp[]): void {
    expect(actual.map((e) => e.what)).toEqual(expected.map((e) => e.what));
    expected.forEach((e, i) => {
      expect(Math.abs(actual[i].t - e.t)).toBeLessThanOrEqual(TOLERANCE);
    });
  }

  // Med frö 56 hinner föräldern och pratkvarnen fram inom samma bild, i olika ordning
  // beroende på bildfrekvensen. Replikerna ska ändå bli desamma.
  it.each([1, 2, 3, 42, 56, 123, 2026])('frö %i ger samma runda på 60 och 120 Hz', (seed) => {
    const slow = trace(seed, 60);
    const fast = trace(seed, 120);

    slow.booths.forEach((stamps, booth) => expectSameStamps(fast.booths[booth], stamps));
    expectSameStamps(fast.knocks, slow.knocks);
    expectSameStamps(fast.parentCatches, slow.parentCatches);
    expectSameStamps(fast.chattyCatches, slow.chattyCatches);

    // Beläggningen är densamma vid varje hel sekund, utom precis kring ett byte.
    slow.perSecond.forEach((occupants, i) => {
      const second = i + 1;
      occupants.forEach((occupant, booth) => {
        const changing = slow.booths[booth].some((e) => Math.abs(e.t - second) <= TOLERANCE);
        if (!changing) expect(fast.perSecond[i][booth]).toBe(occupant);
      });
    });

    // Rundan ska ha innehållit det som jämförs.
    expect(slow.booths.flat().length).toBeGreaterThan(0);
    expect(slow.knocks.length).toBeGreaterThan(0);
    expect(slow.parentCatches.length + slow.chattyCatches.length).toBeGreaterThan(0);
  });
});

describe('guideTarget', () => {
  it('pekar på rätt plats för nästa uppgift', () => {
    const game = calmGame();
    const s = game.state;
    expect(guideTarget(s)).toEqual(SPOT);
    s.tasks.undress = true;
    expect(guideTarget(s)).toEqual(TRUNK);
    s.tasks.packTrunk = true;
    s.player.pos = { x: 5, z: 2.5 };
    expect(guideTarget(s)).toEqual(BOOTH_STATIONS[2]);
    s.tasks.shower = true;
    expect(guideTarget(s)).toEqual(SPOT);
    s.tasks.dry = s.tasks.dress = s.tasks.grabBag = true;
    expect(guideTarget(s)).toEqual(DOOR);
  });

  it('pilen stannar på spelarens eget bås under duschen, även om ett närmare är ledigt', () => {
    const game = calmGame();
    const s = game.state;
    s.tasks.undress = s.tasks.packTrunk = true;
    // Spelaren står i bås 0 men lite närmare bås 1, som är ledigt.
    s.player.inBooth = 0;
    s.showers.booths[0].occupant = 'player';
    s.player.pos = { x: BOOTH_STATIONS[0].x, z: BOOTH_STATIONS[0].z + 1.2 };
    expect(isBoothFree(s.showers, 1)).toBe(true);
    expect(guideTarget(s)).toBe(BOOTH_STATIONS[0]);
    // Pilen pekar på samma bås som handlingen gäller.
    s.player.pos = { x: BOOTH_STATIONS[0].x, z: BOOTH_STATIONS[0].z + 0.9 };
    expect(findAction(s)).toMatchObject({ task: 'shower', booth: 0 });
    expect(guideTarget(s)).toBe(BOOTH_STATIONS[0]);

    // När duschen är klar pekar pilen vidare som vanligt.
    s.tasks.shower = true;
    expect(guideTarget(s)).toEqual(SPOT);
  });

  it('visar ingen pil när alla duschar är upptagna', () => {
    const game = calmGame();
    const s = game.state;
    s.tasks.undress = s.tasks.packTrunk = true;
    for (const booth of s.showers.booths) {
      booth.occupant = 'npc';
      booth.busyLeft = 100;
    }
    expect(guideTarget(s)).toBeNull();
    expect(guideHint(s)).toContain('upptagna');
  });

  it('visar ingenting utanför en pågående runda', () => {
    const game = new Game();
    expect(guideTarget(game.state)).toBeNull();
    expect(guideHint(game.state)).toBeNull();
  });
});
