import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game, findAction, type GameEvent } from '../src/sim/game';
import { guideHint, guideTarget } from '../src/sim/guide';
import { BAG, BOOTH_STATIONS, DOOR, HIDING_SPOTS, SPOT, TRUNK } from '../src/sim/layout';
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
    booth.freeFor = -1e9; // ingen lagkamrat hinner ta båset under testet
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
    expect(a.state.showers).toEqual(b.state.showers);
  });

  it('begränsar långa bilder till maxDt', () => {
    const game = calmGame();
    game.update(5, NO_INPUT);
    expect(game.state.timeLeft).toBeCloseTo(CONFIG.roundSeconds - CONFIG.maxDt);
  });

  it('förlorar när tiden tar slut', () => {
    const game = calmGame();
    const events = idle(game, CONFIG.roundSeconds + 1);
    expect(game.state.phase).toBe('lost');
    expect(events.filter((e) => e.type === 'lost')).toHaveLength(1);
    expect(game.stats().won).toBe(false);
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
    s.showers.booths[2] = { occupant: 'npc', busyLeft: 100, freeFor: 0 };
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
