import { describe, expect, it, vi } from 'vitest';
import { Game, type GameEvent, type GameState } from '../src/sim/game';
import { BOOTH_STATIONS, PARENT_POS } from '../src/sim/layout';

// bubbles.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/bubbles.css', () => ({}));

const {
  ADULT_HEIGHT,
  BUBBLE_MARGIN,
  BUBBLE_SECONDS,
  CHILD_HEIGHT,
  lineFor,
  placeBubble,
  speakerAnchor,
  speakerShown,
  Speech,
  TAIL_HEIGHT,
  TAIL_INSET,
} = await import('../src/ui/bubbles');

function newState(): GameState {
  const game = new Game();
  game.start(3);
  return game.state;
}

describe('placeBubble', () => {
  const size = { width: 160, height: 40 };
  const viewport = { width: 1280, height: 720 };

  it('ligger ovanför punkten och centrerad när det finns plats', () => {
    const placed = placeBubble({ x: 600, y: 400 }, size, viewport);
    expect(placed.left).toBe(600 - 80);
    // Spetsen når ned till punkten: bubblans underkant ligger en spetshöjd ovanför.
    expect(placed.top + size.height + TAIL_HEIGHT).toBe(400);
    expect(placed.tailX).toBe(80);
  });

  it.each([
    ['vänster', { x: 20, y: 400 }],
    ['höger', { x: 1270, y: 400 }],
    ['övre', { x: 600, y: 10 }],
    ['vänster övre hörn', { x: 3, y: 3 }],
    ['höger övre hörn', { x: 1277, y: 3 }],
    ['nedre', { x: 600, y: 900 }],
    ['utanför till vänster', { x: -200, y: 300 }],
    ['utanför till höger', { x: 1500, y: 300 }],
  ] as const)('nära %s kant flyttas bubblan in, och spetsen pekar fortfarande på figuren', (_name, point) => {
    const placed = placeBubble(point, size, viewport);
    expect(placed.left).toBeGreaterThanOrEqual(BUBBLE_MARGIN);
    expect(placed.left + size.width).toBeLessThanOrEqual(viewport.width - BUBBLE_MARGIN);
    expect(placed.top).toBeGreaterThanOrEqual(BUBBLE_MARGIN);
    expect(placed.top + size.height).toBeLessThanOrEqual(viewport.height - BUBBLE_MARGIN);
    // Spetsen sitter på bubblans raka underkant, innanför de rundade hörnen.
    expect(placed.tailX).toBeGreaterThanOrEqual(TAIL_INSET);
    expect(placed.tailX).toBeLessThanOrEqual(size.width - TAIL_INSET);
    // Och så nära figuren i sidled som underkanten räcker.
    const wanted = Math.min(size.width - TAIL_INSET, Math.max(TAIL_INSET, point.x - placed.left));
    expect(placed.tailX).toBe(wanted);
  });

  it('nära kanten pekar spetsen rakt på figuren så länge den står under bubblan', () => {
    const left = placeBubble({ x: 40, y: 400 }, size, viewport);
    expect(left.left).toBe(BUBBLE_MARGIN);
    expect(left.left + left.tailX).toBe(40);
    const right = placeBubble({ x: 1250, y: 400 }, size, viewport);
    expect(right.left).toBe(1280 - BUBBLE_MARGIN - 160);
    expect(right.left + right.tailX).toBe(1250);
  });

  it('en bubbla som är bredare än fönstret börjar vid vänstermarginalen', () => {
    const placed = placeBubble({ x: 100, y: 300 }, { width: 400, height: 40 }, { width: 320, height: 568 });
    expect(placed.left).toBe(BUBBLE_MARGIN);
  });
});

describe('lineFor', () => {
  const state = newState();

  it('förälderns och pratkvarnens repliker kommer ur händelsen', () => {
    expect(lineFor({ type: 'caught', by: 'parent', line: 'Har du druckit vatten?' }, state)).toEqual({
      speaker: 'parent',
      text: 'Har du druckit vatten?',
    });
    expect(lineFor({ type: 'caught', by: 'chatty', line: 'Såg du mitt mål?!' }, state)).toEqual({
      speaker: 'chatty',
      text: 'Såg du mitt mål?!',
    });
  });

  it.each([
    [{ type: 'coldWater' }, 'Brr, kallt!'],
    [{ type: 'slipped' }, 'Aj!'],
    [{ type: 'searchedEmpty', line: 'Bara en gammal tejprulle.' }, 'Bara en gammal tejprulle.'],
    [{ type: 'sockFound' }, 'Där är den!'],
    [{ type: 'miniMiss' }, 'Hoppsan!'],
  ] as Array<[GameEvent, string]>)('spelaren säger sitt vid %o', (event, text) => {
    expect(lineFor(event, state)).toEqual({ speaker: 'player', text });
  });

  it.each([
    { type: 'started' },
    { type: 'taskDone', task: 'undress' },
    { type: 'parentKnock' },
    { type: 'won' },
    { type: 'lost' },
    { type: 'miniStep' },
    { type: 'miniHit' },
  ] as GameEvent[])('övriga händelser ger ingen replik: %o', (event) => {
    expect(lineFor(event, state)).toBeNull();
  });
});

describe('Speech: vem som säger vad just nu', () => {
  function feed(speech: InstanceType<typeof Speech>, state: GameState, now: number, events: GameEvent[]): void {
    state.events = events;
    speech.update(state, now);
  }

  it('en replik visas i 3 s och är sedan borta', () => {
    const state = newState();
    const speech = new Speech();
    feed(speech, state, 10, [{ type: 'slipped' }]);
    expect(BUBBLE_SECONDS).toBe(3);
    expect(speech.line('player', 10)).toBe('Aj!');
    feed(speech, state, 12.9, []);
    expect(speech.line('player', 12.9)).toBe('Aj!');
    feed(speech, state, 13.1, []);
    expect(speech.line('player', 13.1)).toBeNull();
  });

  it('högst en bubbla per talare: en ny replik ersätter den gamla, andra talare rörs inte', () => {
    const state = newState();
    const speech = new Speech();
    feed(speech, state, 1, [{ type: 'caught', by: 'chatty', line: 'Såg du mitt mål?!' }]);
    feed(speech, state, 2, [{ type: 'slipped' }]);
    feed(speech, state, 3, [{ type: 'sockFound' }]);
    expect(speech.line('player', 3)).toBe('Där är den!');
    expect(speech.line('chatty', 3)).toBe('Såg du mitt mål?!');
    expect(speech.line('parent', 3)).toBeNull();
    // Den nya repliken får sina egna 3 s.
    expect(speech.line('player', 5.5)).toBe('Där är den!');
    expect(speech.line('chatty', 4.5)).toBeNull();
  });

  it('"Hoppsan!" visas en gång per moment, inte en gång per miss', () => {
    const state = newState();
    const speech = new Speech();
    state.action = { key: 'task:packTrunk:-', label: '', progress: 0, duration: 1, mini: null };
    feed(speech, state, 1, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 1)).toBe('Hoppsan!');
    // Nästa miss i samma moment förlänger inte bubblan och väcker den inte igen.
    feed(speech, state, 2, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 3.9)).toBe('Hoppsan!');
    expect(speech.line('player', 4.1)).toBeNull();
    feed(speech, state, 6, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 6)).toBeNull();
  });

  it('nästa moment får sitt eget "Hoppsan!"', () => {
    const state = newState();
    const speech = new Speech();
    state.action = { key: 'task:packTrunk:-', label: '', progress: 0, duration: 1, mini: null };
    feed(speech, state, 1, [{ type: 'miniMiss' }]);
    feed(speech, state, 6, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 6)).toBeNull();
    state.action = { key: 'task:dress:-', label: '', progress: 0, duration: 1, mini: null };
    feed(speech, state, 7, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 7)).toBe('Hoppsan!');
  });

  it('avbryts momentet och börjar om räknas det som ett nytt', () => {
    const state = newState();
    const speech = new Speech();
    const pack = { key: 'task:packTrunk:-', label: '', progress: 0, duration: 1, mini: null };
    state.action = { ...pack };
    feed(speech, state, 1, [{ type: 'miniMiss' }]);
    state.action = { key: null, label: '', progress: 0, duration: 0, mini: null };
    feed(speech, state, 5, []);
    state.action = { ...pack };
    feed(speech, state, 6, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 6)).toBe('Hoppsan!');
  });

  it('andra repliker från spelaren begränsas inte', () => {
    const state = newState();
    const speech = new Speech();
    feed(speech, state, 1, [{ type: 'slipped' }]);
    feed(speech, state, 5, [{ type: 'slipped' }]);
    expect(speech.line('player', 5)).toBe('Aj!');
  });

  it('när rundan slutar tas bubblorna bort, och inga nya kommer', () => {
    const state = newState();
    const speech = new Speech();
    feed(speech, state, 1, [{ type: 'slipped' }]);
    state.phase = 'won';
    // Simuleringen står still, så händelsen ligger kvar.
    speech.update(state, 1.1);
    expect(speech.line('player', 1.1)).toBeNull();
  });

  it('en ny runda börjar utan bubblor och med nytt "Hoppsan!"', () => {
    const first = newState();
    const speech = new Speech();
    first.action = { key: 'task:packTrunk:-', label: '', progress: 0, duration: 1, mini: null };
    feed(speech, first, 1, [{ type: 'miniMiss' }]);
    const second = newState();
    second.action = { key: 'task:packTrunk:-', label: '', progress: 0, duration: 1, mini: null };
    feed(speech, second, 1.5, []);
    expect(speech.line('player', 1.5)).toBeNull();
    feed(speech, second, 2, [{ type: 'miniMiss' }]);
    expect(speech.line('player', 2)).toBe('Hoppsan!');
  });

  it('clear tar bort allt', () => {
    const state = newState();
    const speech = new Speech();
    feed(speech, state, 1, [{ type: 'slipped' }]);
    speech.clear();
    expect(speech.line('player', 1)).toBeNull();
  });
});

describe('var bubblan fästs', () => {
  it('spelaren och pratkvarnen: ovanför huvudet där de står', () => {
    const state = newState();
    state.player.pos = { x: 2, z: -1 };
    state.chatty.pos = { x: -3, z: 2 };
    expect(speakerAnchor(state, 'player')).toEqual({ x: 2, y: CHILD_HEIGHT, z: -1 });
    expect(speakerAnchor(state, 'chatty')).toEqual({ x: -3, y: CHILD_HEIGHT, z: 2 });
    expect(CHILD_HEIGHT).toBe(1.9);
  });

  it('föräldern: vid dörren, och högre upp', () => {
    expect(speakerAnchor(newState(), 'parent')).toEqual({ x: PARENT_POS.x, y: ADULT_HEIGHT, z: PARENT_POS.z });
    expect(ADULT_HEIGHT).toBe(2.3);
  });

  it('i ett bås fästs spelarens bubbla vid båsets station', () => {
    const state = newState();
    state.player.pos = { x: 6.4, z: -1.5 };
    state.player.inBooth = 1;
    expect(speakerAnchor(state, 'player')).toEqual({
      x: BOOTH_STATIONS[1].x,
      y: CHILD_HEIGHT,
      z: BOOTH_STATIONS[1].z,
    });
  });

  it('förälderns bubbla visas bara medan föräldern syns', () => {
    const state = newState();
    for (const [phase, shown] of [
      ['away', false],
      ['warning', false],
      ['watching', true],
      ['talking', true],
    ] as const) {
      state.parent.phase = phase;
      expect(speakerShown(state, 'parent'), phase).toBe(shown);
    }
    expect(speakerShown(state, 'player')).toBe(true);
    expect(speakerShown(state, 'chatty')).toBe(true);
  });
});
