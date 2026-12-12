import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import type { Direction } from '../src/sim/direction';
import { Game, findAction, miniFor, type ActionTarget, type GameEvent } from '../src/sim/game';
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
import type { BalanceMini, SequenceMini } from '../src/sim/minigames';
import { isBoothFree } from '../src/sim/obstacles/showers';
import { createRng } from '../src/sim/rng';
import { NO_INPUT, type InputState, type Vec2 } from '../src/sim/types';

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

const MOVES: Record<Direction, { moveX: number; moveZ: number }> = {
  left: { moveX: -1, moveZ: 0 },
  right: { moveX: 1, moveZ: 0 },
  up: { moveX: 0, moveZ: -1 },
  down: { moveX: 0, moveZ: 1 },
};

/** Knappen inne och en riktning (eller ingen). */
function holding(direction: Direction | null): InputState {
  return { ...(direction ? MOVES[direction] : { moveX: 0, moveZ: 0 }), action: true };
}

/** Ett tryck med knappen inne: riktningen i två bildrutor och sedan neutralt i två. */
function tap(game: Game, direction: Direction): GameEvent[] {
  const events: GameEvent[] = [];
  for (const input of [holding(direction), holding(direction), holding(null), holding(null)]) {
    game.update(DT, input);
    events.push(...game.state.events);
  }
  return events;
}

/**
 * Trycker omväxlande åt två håll, `times` gånger. Fortsätter där momentet är: nästa tryck
 * är alltid det som räknas.
 */
function alternate(game: Game, times: number, axis: 'horizontal' | 'vertical' = 'horizontal'): GameEvent[] {
  const first: Direction = axis === 'horizontal' ? 'left' : 'up';
  const events: GameEvent[] = [];
  for (let i = 0; i < times; i++) {
    const mini = game.state.action.mini;
    events.push(...tap(game, (mini?.kind === 'alternate' ? mini.next : null) ?? first));
  }
  return events;
}

/** Håller knappen inne och styr duschens temperatur mot mitten i `seconds` sekunder. */
function steady(game: Game, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  const frames = Math.ceil(seconds / DT);
  for (let i = 0; i < frames; i++) {
    const mini = game.state.action.mini;
    const level = mini?.kind === 'balance' ? mini.level : 0.5;
    game.update(DT, holding(level < 0.45 ? 'right' : level > 0.55 ? 'left' : null));
    events.push(...game.state.events);
  }
  return events;
}

/**
 * Spelar klart det som går att göra där spelaren står, vilket moment det än är.
 * Stannar när handlingen är klar eller byts mot nästa (eller aldrig kom i gång), senast efter 30 s.
 */
function finish(game: Game): GameEvent[] {
  const s = game.state;
  const events: GameEvent[] = [];
  const run = (input: InputState): void => {
    game.update(DT, input);
    events.push(...s.events);
  };
  run(holding(null));
  const key = s.action.key;
  for (let i = 0; i < 30 / DT && key !== null && s.action.key === key; i++) {
    const mini = s.action.mini;
    if (mini === null) run(holding(null));
    else if (mini.kind === 'alternate') {
      const first: Direction = mini.axis === 'horizontal' ? 'left' : 'up';
      events.push(...tap(game, mini.next ?? first));
    } else if (mini.kind === 'timing') {
      if (Math.abs(mini.marker - 0.5) < 0.1 && mini.blocked <= 0) events.push(...tap(game, 'down'));
      else run(holding(null));
    } else if (mini.kind === 'balance') {
      run(holding(mini.level < 0.45 ? 'right' : mini.level > 0.55 ? 'left' : null));
    } else {
      events.push(...tap(game, mini.rows[mini.row][mini.index]));
    }
  }
  return events;
}

const count = (events: GameEvent[], type: GameEvent['type']): number =>
  events.filter((e) => e.type === type).length;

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
    finish(game);
    expect(game.state.tasks.undress).toBe(true);

    walkTo(game, TRUNK);
    finish(game);
    expect(game.state.tasks.packTrunk).toBe(true);

    walkTo(game, BAG);
    hold(game, CONFIG.tasks.towel);
    expect(game.state.tasks.towel).toBe(true);

    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, BOOTH_STATIONS[2]);
    finish(game);
    expect(game.state.tasks.shower).toBe(true);
    expect(game.state.player.inBooth).toBeNull();

    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, SPOT);
    finish(game);
    expect(game.state.tasks.dry).toBe(true);
    finish(game);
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
    alternate(game, 6);
    expect(game.state.action.progress).toBeCloseTo(6 / CONFIG.minigames.undressPresses);
    expect(game.state.action.label).toBe('Ta av utrustningen');
    game.update(DT, NO_INPUT);
    expect(game.state.action.progress).toBe(0);
    expect(game.state.action.key).toBeNull();
    expect(game.state.action.mini).toBeNull();
    expect(game.state.tasks.undress).toBe(false);

    // Momentet börjar om från början: det krävs alla tryck igen.
    alternate(game, CONFIG.minigames.undressPresses - 1);
    expect(game.state.tasks.undress).toBe(false);
    alternate(game, 1);
    expect(game.state.tasks.undress).toBe(true);
  });

  it('det går inte att göra något för långt från platsen', () => {
    const game = calmGame();
    game.state.player.pos = { x: -5, z: 0 };
    expect(findAction(game.state)).toBeNull();
    hold(game, 5);
    expect(game.state.tasks.undress).toBe(false);
  });

  it('utan handduk krävs fler tryck för att torka sig', () => {
    const c = CONFIG.minigames;
    expect(c.dryPressesWithTowel).toBeLessThan(c.dryPressesWithoutTowel);
    const game = calmGame();
    const t = game.state.tasks;
    t.undress = t.packTrunk = t.shower = true;
    game.state.player.pos = { ...SPOT };
    alternate(game, c.dryPressesWithTowel, 'vertical');
    expect(t.dry).toBe(false);
    alternate(game, c.dryPressesWithoutTowel - c.dryPressesWithTowel, 'vertical');
    expect(t.dry).toBe(true);
  });

  it('med handduk räcker det färre antalet tryck', () => {
    const game = calmGame();
    const t = game.state.tasks;
    t.undress = t.packTrunk = t.towel = t.shower = true;
    game.state.player.pos = { ...SPOT };
    alternate(game, CONFIG.minigames.dryPressesWithTowel - 1, 'vertical');
    expect(t.dry).toBe(false);
    alternate(game, 1, 'vertical');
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
    alternate(game, 6);
    expect(s.action.progress).toBeCloseTo(0.5);

    // Föräldern står plötsligt i dörren och ser spelaren.
    s.parent.phase = 'watching';
    s.parent.phaseLeft = CONFIG.parent.stay;
    game.update(DT, { moveX: 0, moveZ: 0, action: true });
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.action.key).toBeNull();
    expect(s.action.mini).toBeNull();
    expect(s.action.progress).toBe(0);

    // Knappen hålls in och spelaren trycker vidare, men inget händer förrän föräldern har
    // pratat klart.
    const during = alternate(game, Math.floor((CONFIG.parent.stun - 0.5) / (4 * DT)));
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.action.progress).toBe(0);
    expect(count(during, 'miniStep')).toBe(0);

    hold(game, 1);
    expect(s.player.stunLeft).toBe(0);
    expect(s.action.mini).toMatchObject({ kind: 'alternate', count: 0 });

    // Momentet börjar om från början.
    alternate(game, CONFIG.minigames.undressPresses - 1);
    expect(s.tasks.undress).toBe(false);
    alternate(game, 1);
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
    finish(game);
    expect(s.action.key).toBeNull();
    expect(s.tasks.dress).toBe(false);
    expect(guideTarget(s)).toBeNull();
    expect(guideHint(s)).toContain('strumpa');

    s.sock.found = true;
    finish(game);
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
    steady(game, CONFIG.minigames.balance.seconds + 3);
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
    const second = 1 / CONFIG.minigames.balance.seconds;
    steady(game, 1);
    expect(s.player.inBooth).toBe(1);
    const before = s.action.progress;
    expect(before).toBeGreaterThan(0.9 * second);

    steady(game, 1); // under tiden blir bås 0 ledigt
    expect(isBoothFree(s.showers, 0)).toBe(true);
    expect(s.player.inBooth).toBe(1);
    expect(s.showers.booths[1].occupant).toBe('player');
    expect(s.action.progress).toBeGreaterThan(before + 0.9 * second);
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
    steady(game, CONFIG.minigames.balance.seconds + 3);
    expect(game.state.tasks.shower).toBe(false);
  });

  const balance = (game: Game): BalanceMini => {
    const mini = game.state.action.mini;
    if (mini?.kind !== 'balance') throw new Error('duschens moment pågår inte');
    return mini;
  };

  it('kallt vatten flyttar temperaturen till den kalla änden och ger coldWater en gång', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.coldPlanned = true;
    s.showers.coldAt = 0.5;
    const events: GameEvent[] = [];
    let chilledAt = -1;
    for (let i = 0; i < 20 / DT && !s.tasks.shower; i++) {
      events.push(...steady(game, DT));
      if (s.events.some((e) => e.type === 'coldWater')) {
        chilledAt = s.action.progress;
        // Samma bildruta: temperaturen står i den kalla änden (så när som på ett stegs styrning).
        expect(balance(game).level).toBeLessThan(0.02);
      }
    }
    expect(count(events, 'coldWater')).toBe(1);
    expect(chilledAt).toBeGreaterThanOrEqual(0.5);
    expect(chilledAt).toBeLessThan(0.51);
    // Duschen går att göra klart efteråt: det kalla kostar bara tiden det tar att styra tillbaka.
    expect(s.tasks.shower).toBe(true);
  });

  it('kallt vatten kommer inte en gång till om duschen börjas om', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.coldPlanned = true;
    s.showers.coldAt = 0.1;
    const first = steady(game, 2);
    expect(count(first, 'coldWater')).toBe(1);
    game.update(DT, NO_INPUT);
    expect(s.player.inBooth).toBeNull();
    const second = steady(game, 20);
    expect(s.tasks.shower).toBe(true);
    expect(count(second, 'coldWater')).toBe(0);
  });

  it('utan planerat kallvatten kommer inget', () => {
    const game = readyToShower();
    const events = steady(game, 20);
    expect(game.state.tasks.shower).toBe(true);
    expect(count(events, 'coldWater')).toBe(0);
  });

  it('duschen går inte framåt medan temperaturen är utanför fältet', () => {
    const game = readyToShower();
    const s = game.state;
    steady(game, 1);
    // Spelaren håller emot åt fel håll: temperaturen går i botten och stannar där.
    for (let i = 0; i < 2 / DT; i++) game.update(DT, holding('left'));
    expect(balance(game).level).toBe(0);
    const stuck = s.action.progress;
    expect(stuck).toBeGreaterThan(0);
    for (let i = 0; i < 5 / DT; i++) game.update(DT, holding('left'));
    expect(s.action.progress).toBe(stuck);
    expect(s.tasks.shower).toBe(false);
    expect(s.player.inBooth).toBe(2);

    // Tillbaka i fältet går den framåt igen.
    steady(game, 2);
    expect(s.action.progress).toBeGreaterThan(stuck);
  });

  it('utan styrning glider temperaturen ur fältet, så duschen tar mycket längre tid', () => {
    // Man kan aldrig misslyckas helt: glidningen vänder då och då, så den som bara håller in
    // knappen blir klar till slut. Men det kostar tid.
    const secondsToShower = (seed: number, play: (game: Game) => void): number => {
      const game = readyToShower();
      // Olika frön ger olika glidning: båset får en egen generator.
      game.state.showers.booths[2].rng = createRng(seed);
      const start = game.state.elapsed;
      for (let i = 0; i < 80 && !game.state.tasks.shower; i++) play(game);
      return game.state.tasks.shower ? game.state.elapsed - start : Infinity;
    };
    let steered = 0;
    let unsteered = 0;
    for (let seed = 1; seed <= 20; seed++) {
      steered += secondsToShower(seed, (game) => steady(game, 1));
      unsteered += secondsToShower(seed, (game) => hold(game, 1));
    }
    const needed = CONFIG.minigames.balance.seconds;
    expect(steered / 20).toBeLessThan(needed + 1.5);
    expect(unsteered / 20).toBeGreaterThan(needed * 2);
  });
});

describe('Game: moment', () => {
  /** Ställer spelaren där `target` görs, med allt före det avklarat. */
  function at(target: 'undress' | 'packTrunk' | 'shower' | 'dry' | 'dress'): Game {
    const game = calmGame();
    const s = game.state;
    const order = ['undress', 'packTrunk', 'shower', 'dry', 'dress'] as const;
    for (const task of order.slice(0, order.indexOf(target))) s.tasks[task] = true;
    const pos = target === 'packTrunk' ? TRUNK : target === 'shower' ? BOOTH_STATIONS[2] : SPOT;
    s.player.pos = { ...pos };
    return game;
  }

  it('varje uppgift får rätt moment', () => {
    const c = CONFIG.minigames;

    const undress = at('undress');
    undress.update(DT, holding(null));
    expect(undress.state.action).toMatchObject({ progress: 0, duration: 1 });
    expect(undress.state.action.mini).toEqual({
      kind: 'alternate',
      axis: 'horizontal',
      count: 0,
      needed: c.undressPresses,
      next: null,
    });

    const pack = at('packTrunk');
    pack.update(DT, holding(null));
    expect(pack.state.action.mini).toMatchObject({ kind: 'timing', hits: 0, needed: c.timing.hits });

    const shower = at('shower');
    shower.update(DT, holding(null));
    expect(shower.state.action.mini).toMatchObject({ kind: 'balance', needed: c.balance.seconds });

    const dry = at('dry');
    dry.update(DT, holding(null));
    expect(dry.state.action.mini).toMatchObject({
      kind: 'alternate',
      axis: 'vertical',
      needed: c.dryPressesWithoutTowel,
    });

    const dryWithTowel = at('dry');
    dryWithTowel.state.tasks.towel = true;
    dryWithTowel.update(DT, holding(null));
    expect(dryWithTowel.state.action.mini).toMatchObject({
      kind: 'alternate',
      axis: 'vertical',
      needed: c.dryPressesWithTowel,
    });

    const dress = at('dress');
    dress.update(DT, holding(null));
    expect(dress.state.action.mini).toMatchObject({ kind: 'sequence', row: 0, index: 0 });
    expect((dress.state.action.mini as SequenceMini).rows).toEqual(dress.state.dressRows);
  });

  it('miniFor väljer moment per uppgift, och håll in-uppgifterna har inget', () => {
    const s = calmGame().state;
    const task = (name: 'undress' | 'packTrunk' | 'towel' | 'dry' | 'dress' | 'grabBag'): ActionTarget => ({
      kind: 'task',
      task: name,
      pos: SPOT,
      booth: null,
    });
    expect(miniFor(task('undress'), s)?.kind).toBe('alternate');
    expect(miniFor(task('packTrunk'), s)?.kind).toBe('timing');
    expect(miniFor({ kind: 'task', task: 'shower', pos: BOOTH_STATIONS[1], booth: 1 }, s)?.kind).toBe('balance');
    expect(miniFor(task('dry'), s)?.kind).toBe('alternate');
    expect(miniFor(task('dress'), s)?.kind).toBe('sequence');
    expect(miniFor(task('towel'), s)).toBeNull();
    expect(miniFor(task('grabBag'), s)).toBeNull();
    expect(miniFor({ kind: 'search', spot: 0, pos: HIDING_SPOTS[0].pos }, s)).toBeNull();
  });

  it('duschens glidning dras ur båsets egen slump, inte ur någon annans', () => {
    const game = at('shower');
    const s = game.state;
    const others = [s.showers.booths[0].rng, s.showers.booths[1].rng];
    const twin = at('shower');
    steady(game, 3);
    // Bås 0 och 1 har inte rörts: deras nästa tal är desamma som i en orörd runda.
    others.forEach((rng, i) => expect(rng.next()).toBe(twin.state.showers.booths[i].rng.next()));
  });

  it('att bara hålla in knappen klarar inte Ta av utrustningen', () => {
    const game = at('undress');
    const events = hold(game, 10);
    expect(game.state.tasks.undress).toBe(false);
    expect(game.state.action.key).toBe('task:undress:-');
    expect(game.state.action.progress).toBe(0);
    expect(count(events, 'miniStep')).toBe(0);
  });

  it('en riktning som hålls in räknas som ett enda tryck', () => {
    const game = at('undress');
    let steps = 0;
    for (let i = 0; i < 120; i++) {
      game.update(DT, holding('left'));
      steps += count(game.state.events, 'miniStep');
    }
    expect(steps).toBe(1);
    expect(game.state.action.mini).toMatchObject({ count: 1, next: 'right' });
  });

  it('omväxlande vänster och höger med knappen inne klarar Ta av utrustningen', () => {
    const game = at('undress');
    const needed = CONFIG.minigames.undressPresses;
    const events = alternate(game, needed - 1);
    expect(count(events, 'miniStep')).toBe(needed - 1);
    expect(count(events, 'taskDone')).toBe(0);
    expect(game.state.action.progress).toBeCloseTo((needed - 1) / needed);
    expect(game.state.action.duration).toBe(1);

    const last = alternate(game, 1);
    // Sista trycket: först miniStep, sedan taskDone, i samma bildruta.
    expect(last).toEqual([{ type: 'miniStep' }, { type: 'taskDone', task: 'undress' }]);
    expect(game.state.tasks.undress).toBe(true);
    expect(game.state.action.mini).toBeNull();
  });

  it('ett tryck i en bildruta utan tid räknas först i nästa riktiga bildruta, och bara en gång', () => {
    const game = at('undress');
    const s = game.state;
    game.update(DT, holding(null));
    for (const bad of [Number.NaN, -1, 0]) {
      game.update(bad, holding('left'));
      expect(s.events).toEqual([]);
      expect(s.action.progress).toBe(0);
    }
    game.update(DT, holding('left'));
    expect(s.events).toEqual([{ type: 'miniStep' }]);
    game.update(DT, holding('left'));
    expect(s.events).toEqual([]);
    expect(s.action.mini).toMatchObject({ count: 1 });
  });

  it('tryck utan knappen inne räknas inte', () => {
    const game = at('undress');
    for (let i = 0; i < 30; i++) {
      game.update(DT, { moveX: i % 8 < 4 ? -1 : 1, moveZ: 0, action: false });
      expect(game.state.events).toEqual([]);
    }
    expect(game.state.action.key).toBeNull();
  });

  it('pricka ger miniHit vid träff och miniMiss vid miss, och tre träffar packar trunken', () => {
    const game = at('packTrunk');
    const s = game.state;
    // Markören börjar i ena änden: ett tryck direkt är en miss.
    game.update(DT, holding(null));
    const miss = tap(game, 'down');
    expect(miss).toEqual([{ type: 'miniMiss' }]);
    expect(s.action.progress).toBe(0);

    const events = finish(game);
    expect(count(events, 'miniHit')).toBe(CONFIG.minigames.timing.hits);
    expect(count(events, 'miniMiss')).toBe(0);
    expect(events[events.length - 1]).toEqual({ type: 'taskDone', task: 'packTrunk' });
    expect(s.tasks.packTrunk).toBe(true);
  });

  it('rätt ordning ger miniStep per pil, miniHit per rad och miniMiss vid fel pil', () => {
    const game = at('dress');
    const s = game.state;
    const rows = s.dressRows;
    game.update(DT, holding(null));

    const wrong = (['left', 'right', 'up', 'down'] as const).find((d) => d !== rows[0][0])!;
    expect(tap(game, wrong)).toEqual([{ type: 'miniMiss' }]);
    expect(s.action.progress).toBe(0);

    expect(tap(game, rows[0][0])).toEqual([{ type: 'miniStep' }]);
    expect(s.action.progress).toBeCloseTo(1 / 9);
    expect(tap(game, rows[0][1])).toEqual([{ type: 'miniStep' }]);
    expect(tap(game, rows[0][2])).toEqual([{ type: 'miniStep' }, { type: 'miniHit' }]);
    expect(s.action.progress).toBeCloseTo(1 / 3);

    const rest = finish(game);
    expect(count(rest, 'miniStep')).toBe(6);
    expect(count(rest, 'miniHit')).toBe(2);
    expect(rest.slice(-3)).toEqual([
      { type: 'miniStep' },
      { type: 'miniHit' },
      { type: 'taskDone', task: 'dress' },
    ]);
    expect(s.tasks.dress).toBe(true);
  });

  it('spelaren står still under ett moment även om riktningar trycks, och kan gå igen när knappen släpps', () => {
    const game = at('undress');
    const s = game.state;
    const start = { ...s.player.pos };
    game.update(DT, holding(null));
    expect(s.action.mini).not.toBeNull();

    for (const direction of ['left', 'up', 'right', 'down'] as const) {
      for (let i = 0; i < 30; i++) {
        game.update(DT, holding(direction));
        expect(s.player.pos).toEqual(start);
        expect(s.player.moving).toBe(false);
      }
    }
    expect(s.action.key).toBe('task:undress:-');

    // Släpper knappen: samma riktning flyttar nu figuren.
    for (let i = 0; i < 10; i++) game.update(DT, { moveX: -1, moveZ: 0, action: false });
    expect(s.player.pos.x).toBeLessThan(start.x - 0.4);
    expect(s.action.mini).toBeNull();
  });

  it('figuren rycker inte till när momentet blir klart: rörelsen är låst tills riktningen eller knappen släpps', () => {
    const game = at('undress');
    const s = game.state;
    const start = { ...s.player.pos };
    game.update(DT, holding(null));
    alternate(game, CONFIG.minigames.undressPresses - 1);
    const mini = s.action.mini;
    const last = mini?.kind === 'alternate' ? mini.next! : 'left';

    // Sista trycket gör momentet klart, och spelaren håller kvar både riktningen och knappen.
    game.update(DT, holding(last));
    expect(s.tasks.undress).toBe(true);
    expect(s.action.mini).toBeNull();
    for (let i = 0; i < 0.5 / DT; i++) {
      game.update(DT, holding(last));
      expect(s.player.pos).toEqual(start);
      expect(s.player.moving).toBe(false);
    }

    // Släpper riktningen en bildruta och trycker den igen: nu går figuren.
    game.update(DT, holding(null));
    expect(s.player.pos).toEqual(start);
    // (Bara några steg: en bit bort börjar nästa uppgift, och den låser rörelsen igen.)
    for (let i = 0; i < 4; i++) game.update(DT, holding(last));
    expect(Math.abs(s.player.pos.x - start.x)).toBeGreaterThan(0.2);
  });

  it('efter ett klart moment räcker det att släppa knappen för att kunna gå, även med riktningen kvar', () => {
    const game = at('undress');
    const s = game.state;
    const start = { ...s.player.pos };
    game.update(DT, holding(null));
    alternate(game, CONFIG.minigames.undressPresses - 1);
    const mini = s.action.mini;
    const last = mini?.kind === 'alternate' ? mini.next! : 'left';
    game.update(DT, holding(last));
    expect(s.tasks.undress).toBe(true);
    for (let i = 0; i < 5; i++) game.update(DT, holding(last));
    expect(s.player.pos).toEqual(start);

    for (let i = 0; i < 10; i++) game.update(DT, { ...MOVES[last], action: false });
    expect(Math.abs(s.player.pos.x - start.x)).toBeGreaterThan(0.4);
  });

  it('låset från en runda följer inte med till nästa', () => {
    const game = at('undress');
    game.update(DT, holding(null));
    alternate(game, CONFIG.minigames.undressPresses - 1);
    const mini = game.state.action.mini;
    const last = mini?.kind === 'alternate' ? mini.next! : 'left';
    game.update(DT, holding(last));
    game.update(DT, holding(last));

    game.start(1);
    game.state.puddles.puddles = [];
    game.state.player.pos = { x: 0, z: 0 };
    const start = { ...game.state.player.pos };
    // Ingenting går att göra mitt i rummet, så riktningen flyttar figuren fast knappen är inne.
    expect(findAction(game.state)).toBeNull();
    for (let i = 0; i < 10; i++) game.update(DT, holding(last));
    expect(Math.abs(game.state.player.pos.x - start.x)).toBeGreaterThan(0.4);
  });

  it('släppt knapp avbryter momentet och framsteget börjar om', () => {
    const game = at('dress');
    const s = game.state;
    const rows = s.dressRows;
    game.update(DT, holding(null));
    for (const direction of [...rows[0], rows[1][0]]) tap(game, direction);
    expect(s.action.mini).toMatchObject({ row: 1, index: 1 });

    game.update(DT, NO_INPUT);
    expect(s.action).toEqual({ key: null, label: '', progress: 0, duration: 0, mini: null });

    game.update(DT, holding(null));
    expect(s.action.mini).toMatchObject({ kind: 'sequence', row: 0, index: 0 });
    expect(s.action.progress).toBe(0);
  });

  it('bedövning avbryter momentet och framsteget börjar om', () => {
    const game = at('packTrunk');
    const s = game.state;
    game.update(DT, holding(null));
    // En träff först.
    for (let i = 0; i < 200 && s.action.progress === 0; i++) {
      const mini = s.action.mini;
      if (mini?.kind === 'timing' && Math.abs(mini.marker - 0.5) < 0.1) tap(game, 'down');
      else game.update(DT, holding(null));
    }
    expect(s.action.progress).toBeCloseTo(1 / 3);

    s.chatty.schedule = [];
    s.player.stunLeft = 0.5;
    s.player.stunKind = 'talk';
    game.update(DT, holding(null));
    expect(s.action.mini).toBeNull();
    expect(s.action.progress).toBe(0);
    hold(game, 0.6);
    expect(s.action.mini).toMatchObject({ kind: 'timing', hits: 0 });
  });

  it('rundans slut kastar momentet', () => {
    const game = at('undress');
    alternate(game, 4);
    game.state.timeLeft = DT / 2;
    game.update(DT, holding(null));
    expect(game.state.phase).toBe('lost');
    expect(game.state.action.mini).toBeNull();
    expect(game.state.action.key).toBeNull();
  });

  it('klä på sig-raderna är desamma efter ett avbrott och för samma frö, och olika för olika frön', () => {
    const game = at('dress');
    const s = game.state;
    const { rows, length } = CONFIG.minigames.sequence;
    expect(s.dressRows).toHaveLength(rows);
    for (const row of s.dressRows) {
      expect(row).toHaveLength(length);
      row.forEach((direction, i) => expect(direction).not.toBe(row[i - 1]));
    }

    game.update(DT, holding(null));
    const before = (s.action.mini as SequenceMini).rows;
    tap(game, before[0][0]);
    game.update(DT, NO_INPUT);
    game.update(DT, holding(null));
    expect((s.action.mini as SequenceMini).rows).toEqual(before);
    expect(s.dressRows).toEqual(before);

    const rowsFor = (seed: number): string => {
      const other = new Game();
      other.start(seed);
      return JSON.stringify(other.state.dressRows);
    };
    expect(rowsFor(1)).toBe(JSON.stringify(before));
    expect(rowsFor(7)).toBe(rowsFor(7));
    const distinct = new Set(Array.from({ length: 20 }, (_, i) => rowsFor(i + 1)));
    expect(distinct.size).toBeGreaterThan(10);
  });

  it('klä på sig-raderna påverkar inte rundans övriga slump', () => {
    // Hindren dras före raderna, så de är desamma som de alltid har varit för fröet.
    const game = new Game();
    game.start(42);
    expect(game.state.sock.hiddenAt).toBeGreaterThanOrEqual(0);
    const again = new Game();
    again.start(42);
    expect(again.state.dressRows).toEqual(game.state.dressRows);
    expect(again.state.puddles).toEqual(game.state.puddles);
  });

  describe('håll in-uppgifterna', () => {
    it('handduken hämtas genom att hålla in knappen, och rörelsen är inte låst', () => {
      const game = calmGame();
      const s = game.state;
      s.player.pos = { ...BAG };
      game.update(DT, holding(null));
      expect(s.action).toMatchObject({ key: 'task:towel:-', mini: null, duration: CONFIG.tasks.towel });

      // Går man i väg med knappen inne följer figuren med, och handlingen avbryts utom räckhåll.
      const x = s.player.pos.x;
      for (let i = 0; i < 60; i++) game.update(DT, holding('left'));
      expect(s.player.pos.x).toBeLessThan(x - 3);
      expect(s.action.key).toBeNull();
      expect(s.tasks.towel).toBe(false);

      s.player.pos = { ...BAG };
      const events = hold(game, CONFIG.tasks.towel);
      expect(s.tasks.towel).toBe(true);
      expect(count(events, 'miniStep') + count(events, 'miniHit') + count(events, 'miniMiss')).toBe(0);
    });

    it('väska och klubba tas genom att hålla in knappen', () => {
      const game = calmGame();
      const s = game.state;
      s.tasks.undress = s.tasks.packTrunk = s.tasks.shower = s.tasks.dry = s.tasks.dress = true;
      s.player.pos = { ...SPOT };
      game.update(DT, holding(null));
      expect(s.action).toMatchObject({ key: 'task:grabBag:-', mini: null, duration: CONFIG.tasks.grabBag });
      hold(game, CONFIG.tasks.grabBag - 0.2);
      expect(s.tasks.grabBag).toBe(false);
      hold(game, 0.2);
      expect(s.tasks.grabBag).toBe(true);
    });

    it('letandet är håll in, och riktningar under tiden flyttar figuren', () => {
      const game = calmGame();
      const s = game.state;
      s.sock.found = false;
      s.sock.hiddenAt = 3;
      s.player.pos = { ...HIDING_SPOTS[3].pos };
      game.update(DT, holding(null));
      expect(s.action).toMatchObject({ key: 'search:3', mini: null, duration: CONFIG.sock.searchSeconds });
      const before = { ...s.player.pos };
      game.update(DT, holding('down'));
      game.update(DT, holding('up'));
      game.update(DT, holding('left'));
      game.update(DT, holding('right'));
      expect(s.player.moving).toBe(true);
      s.player.pos = before;
      const events = hold(game, CONFIG.sock.searchSeconds);
      expect(events).toContainEqual({ type: 'sockFound' });
    });
  });

  describe('samma frö och samma inmatning oavsett bildfrekvens', () => {
    /** Inmatningen som funktion av tiden: kränger av utrustningen och springer sedan mot trunken. */
    function script(t: number): InputState {
      if (t < 0.3) return NO_INPUT;
      if (t < 2.7) {
        const beat = Math.floor((t - 0.3) / 0.1) % 4;
        return holding(beat === 0 ? 'left' : beat === 2 ? 'right' : null);
      }
      return t >= 4 && t < 5 ? { moveX: -1, moveZ: 0.2, action: false } : NO_INPUT;
    }

    function run(fps: number): { steps: number; doneAt: number; game: Game } {
      const game = new Game();
      game.start(5);
      const s = game.state;
      s.puddles.puddles = [];
      s.parent.schedule = [];
      s.chatty.schedule = [];
      let steps = 0;
      let doneAt = -1;
      for (let i = 0; i < 6 * fps; i++) {
        game.update(1 / fps, script(i / fps));
        steps += count(s.events, 'miniStep');
        if (s.events.some((e) => e.type === 'taskDone')) doneAt = (i + 1) / fps;
      }
      return { steps, doneAt, game };
    }

    it('ett skript med ett moment ger samma runda vid 60 och 120 Hz', () => {
      const slow = run(60);
      const fast = run(120);
      expect(slow.steps).toBe(CONFIG.minigames.undressPresses);
      expect(fast.steps).toBe(slow.steps);
      expect(slow.game.state.tasks.undress).toBe(true);
      expect(fast.game.state.tasks.undress).toBe(true);
      expect(Math.abs(fast.doneAt - slow.doneAt)).toBeLessThanOrEqual(2 / 60);
      // Högst en bildrutas gång skiljer (4 m/s i 1/60 s).
      expect(Math.abs(fast.game.state.player.pos.x - slow.game.state.player.pos.x)).toBeLessThan(0.1);
      expect(Math.abs(fast.game.state.player.pos.z - slow.game.state.player.pos.z)).toBeLessThan(0.1);
      expect(slow.game.state.player.pos.x).toBeLessThan(SPOT.x - 2);
      expect(fast.game.state.dressRows).toEqual(slow.game.state.dressRows);
    });

    it('duschen tar lika lång tid vid 30, 60 och 120 Hz med samma styrning', () => {
      // Styrningen är en funktion av tiden, inte av det spelaren ser, så att den är exakt
      // densamma: knappen inne och vänster, höger eller inget i fasta perioder.
      const showerScript = (t: number): InputState =>
        holding((['left', null, 'right', null] as const)[Math.floor(t / 0.35) % 4]);
      const showerRun = (fps: number): { progress: number[]; coldAt: number } => {
        const game = new Game();
        game.start(9);
        const s = game.state;
        s.puddles.puddles = [];
        s.parent.schedule = [];
        s.chatty.schedule = [];
        for (const booth of s.showers.booths) {
          booth.occupant = 'none';
          booth.takeIn = Infinity;
        }
        s.showers.coldPlanned = true;
        s.showers.coldAt = 0.3;
        s.tasks.undress = s.tasks.packTrunk = true;
        s.player.pos = { ...BOOTH_STATIONS[0] };
        const progress: number[] = [];
        let coldAt = -1;
        for (let i = 0; i < 12 * fps; i++) {
          game.update(1 / fps, showerScript(i / fps));
          if (s.events.some((e) => e.type === 'coldWater')) coldAt = (i + 1) / fps;
          if ((i + 1) % (fps / 2) === 0) progress.push(s.tasks.shower ? 1 : s.action.progress);
        }
        return { progress, coldAt };
      };
      const [coarse, ...finer] = [30, 60, 120].map(showerRun);
      expect(coarse.coldAt).toBeGreaterThan(0);
      expect(Math.max(...coarse.progress)).toBeGreaterThan(0.3);
      for (const run of finer) {
        expect(Math.abs(run.coldAt - coarse.coldAt)).toBeLessThanOrEqual(0.1);
        run.progress.forEach((value, i) => expect(Math.abs(value - coarse.progress[i])).toBeLessThan(0.02));
      }
    });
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
