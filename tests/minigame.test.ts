import { describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { Game, miniFor, type ActionTarget } from '../src/sim/game';
import { BOOTH_STATIONS, SPOT, TRUNK } from '../src/sim/layout';
import {
  createAlternate,
  createBalance,
  createTiming,
  type MiniState,
  type SequenceMini,
} from '../src/sim/minigames';
import { createRng } from '../src/sim/rng';
import type { TaskId } from '../src/sim/tasks';

// minigame.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/minigame.css', () => ({}));

const { BIG_INSTRUCTION_SECONDS, InstructionTutor, describeMini, previewMini } = await import(
  '../src/ui/minigame'
);

const M = CONFIG.minigames;

function sequence(row: number, index: number): SequenceMini {
  return {
    kind: 'sequence',
    rows: [
      ['up', 'left', 'down'],
      ['right', 'up', 'right'],
      ['down', 'left', 'up'],
    ],
    row,
    index,
  };
}

const ALL_MINIS: readonly MiniState[] = [
  createAlternate('horizontal', M.undressPresses),
  createAlternate('vertical', M.dryPressesWithTowel),
  createTiming(),
  createBalance(createRng(1)),
  sequence(0, 0),
];

describe('describeMini: håll in', () => {
  it('utan moment visas håll in-läget, med förloppsringen', () => {
    expect(describeMini(null, false)).toEqual({
      kind: 'hold',
      instruction: 'Håll in MELLANSLAG',
      ring: true,
    });
    expect(describeMini(null, true)).toEqual({
      kind: 'hold',
      instruction: 'Håll in knappen',
      ring: true,
    });
  });
});

describe('describeMini: kränga och gnugga', () => {
  it('kränga visar vänster och höger, gnugga upp och ned, båda med förloppsringen', () => {
    const undress = describeMini(createAlternate('horizontal', 12), false);
    expect(undress).toMatchObject({ kind: 'alternate', ring: true });
    expect(undress.kind === 'alternate' && undress.arrows.map((a) => a.direction)).toEqual(['left', 'right']);

    const dry = describeMini(createAlternate('vertical', 8), false);
    expect(dry.kind === 'alternate' && dry.arrows.map((a) => a.direction)).toEqual(['up', 'down']);
  });

  it('före första trycket är båda pilarna tända', () => {
    const view = describeMini(createAlternate('horizontal', 12), false);
    expect(view.kind === 'alternate' && view.arrows.map((a) => a.lit)).toEqual([true, true]);
  });

  it('därefter är bara pilen som ska tryckas härnäst tänd', () => {
    for (const [axis, next, lit] of [
      ['horizontal', 'left', [true, false]],
      ['horizontal', 'right', [false, true]],
      ['vertical', 'up', [true, false]],
      ['vertical', 'down', [false, true]],
    ] as const) {
      const view = describeMini({ ...createAlternate(axis, 12), count: 3, next }, false);
      expect(view.kind === 'alternate' && view.arrows.map((a) => a.lit), `${axis}, ${next}`).toEqual(lit);
    }
  });
});

describe('describeMini: pricka', () => {
  it('markörens läge kommer ur tillståndet och fältets gränser ur config', () => {
    const view = describeMini({ ...createTiming(), marker: 0.42 }, false);
    expect(view).toMatchObject({ kind: 'timing', marker: 0.42, ring: false });
    if (view.kind !== 'timing') throw new Error('fel sorts ruta');
    expect(view.zone.from).toBeCloseTo(0.5 - M.timing.zoneWidth / 2, 9);
    expect(view.zone.to).toBeCloseTo(0.5 + M.timing.zoneWidth / 2, 9);
  });

  it('antalet ifyllda prickar är träffarna, av så många som krävs', () => {
    for (let hits = 0; hits <= M.timing.hits; hits++) {
      expect(describeMini({ ...createTiming(), hits }, false)).toMatchObject({ hits, needed: M.timing.hits });
    }
  });

  it('visar när tryck inte räknas efter en miss', () => {
    expect(describeMini(createTiming(), false)).toMatchObject({ blocked: false });
    expect(describeMini({ ...createTiming(), blocked: 0.2 }, false)).toMatchObject({ blocked: true });
  });
});

describe('describeMini: lagom varmt', () => {
  it('markören följer temperaturen, och fältet är mitten av mätaren', () => {
    const mini = createBalance(createRng(3));
    for (const level of [0, 0.31, 0.5, 1]) {
      const view = describeMini({ ...mini, level }, false);
      expect(view).toMatchObject({ kind: 'balance', marker: level, ring: true });
      if (view.kind !== 'balance') throw new Error('fel sorts ruta');
      expect(view.zone.from).toBeCloseTo(0.5 - M.balance.zoneWidth / 2, 9);
      expect(view.zone.to).toBeCloseTo(0.5 + M.balance.zoneWidth / 2, 9);
    }
  });
});

describe('describeMini: rätt ordning', () => {
  it('visar den pågående radens pilar och hur många som är tryckta', () => {
    expect(describeMini(sequence(0, 0), false)).toMatchObject({
      kind: 'sequence',
      arrows: ['up', 'left', 'down'],
      filled: 0,
      ring: false,
    });
    expect(describeMini(sequence(1, 2), false)).toMatchObject({
      arrows: ['right', 'up', 'right'],
      filled: 2,
    });
  });

  it('plaggets namn följer raden: byxor, tröja, skor', () => {
    expect(describeMini(sequence(0, 1), false)).toMatchObject({ garment: 'Byxor' });
    expect(describeMini(sequence(1, 0), false)).toMatchObject({ garment: 'Tröja' });
    expect(describeMini(sequence(2, 2), false)).toMatchObject({ garment: 'Skor' });
  });

  it('ett klart moment visar sista raden med alla pilar ifyllda', () => {
    expect(describeMini(sequence(3, 0), false)).toMatchObject({
      garment: 'Skor',
      arrows: ['down', 'left', 'up'],
      filled: 3,
    });
  });
});

describe('describeMini: instruktionerna', () => {
  it('nämner MELLANSLAG på tangentbord och GÖR på touch', () => {
    for (const mini of ALL_MINIS) {
      const keyboard = describeMini(mini, false).instruction;
      const touch = describeMini(mini, true).instruction;
      expect(keyboard, mini.kind).toMatch(/^Håll in MELLANSLAG och /);
      expect(keyboard).not.toContain('GÖR');
      expect(touch, mini.kind).toMatch(/^Håll in GÖR och /);
      expect(touch).not.toContain('MELLANSLAG');
      // Resten av meningen är densamma.
      expect(touch.replace('GÖR', 'MELLANSLAG')).toBe(keyboard);
    }
  });

  // Pilarna i texten följs av U+FE0E (visa som text), så att telefoner inte ritar ◀ ▶ som emoji,
  // och mellanrummet i ett pilpar är hårt (U+00A0), så att paret inte delas på två rader.
  const plain = (text: string): string => text.replaceAll('\uFE0E', '').replaceAll('\u00A0', ' ');

  it('säger vad man ska göra i varje moment', () => {
    expect(ALL_MINIS.map((mini) => plain(describeMini(mini, true).instruction))).toEqual([
      'Håll in GÖR och tryck ◀ ▶ omväxlande',
      'Håll in GÖR och tryck ▲ ▼ omväxlande',
      'Håll in GÖR och tryck ▼ i det gröna',
      'Håll in GÖR och håll värmen i det gröna med ◀ ▶',
      'Håll in GÖR och tryck pilarna i ordning',
    ]);
  });

  it('vänster- och högerpilen i texten ritas som text, inte som emoji', () => {
    const text = describeMini(ALL_MINIS[0], false).instruction;
    expect(text).toContain('◀\uFE0E');
    expect(text).toContain('▶\uFE0E');
  });

  it('ett pilpar delas aldrig på två rader', () => {
    expect(describeMini(ALL_MINIS[0], false).instruction).toContain('◀\uFE0E\u00A0▶');
    expect(describeMini(ALL_MINIS[1], false).instruction).toContain('▲\u00A0▼');
    expect(describeMini(ALL_MINIS[3], false).instruction).toContain('◀\uFE0E\u00A0▶');
  });

  it('instruktionen ändras inte under momentets gång', () => {
    const before = describeMini(createAlternate('horizontal', 12), false).instruction;
    const during = describeMini({ ...createAlternate('horizontal', 12), count: 5, next: 'left' }, false).instruction;
    expect(during).toBe(before);
    expect(describeMini(sequence(2, 1), false).instruction).toBe(describeMini(sequence(0, 0), false).instruction);
  });
});

describe('previewMini: momentet så som det ser ut innan knappen hålls in', () => {
  const PLACES: Partial<Record<TaskId, ActionTarget>> = {
    undress: { kind: 'task', task: 'undress', pos: SPOT, booth: null },
    packTrunk: { kind: 'task', task: 'packTrunk', pos: TRUNK, booth: null },
    shower: { kind: 'task', task: 'shower', pos: BOOTH_STATIONS[1], booth: 1 },
    dry: { kind: 'task', task: 'dry', pos: SPOT, booth: null },
    dress: { kind: 'task', task: 'dress', pos: SPOT, booth: null },
  };

  function game(): Game {
    const g = new Game();
    g.start(5);
    return g;
  }

  it('är samma sorts moment som spelet sedan startar, i sitt utgångsläge', () => {
    for (const [task, target] of Object.entries(PLACES)) {
      const preview = previewMini(target, game().state);
      const real = miniFor(target, game().state);
      expect(preview?.kind, task).toBe(real?.kind);
      if (task !== 'shower') expect(preview, task).toEqual(real);
    }
    expect(previewMini(PLACES.shower!, game().state)).toMatchObject({ level: 0.5, inZone: 0 });
  });

  it('håll in-uppgifterna och sökningen har inget moment', () => {
    const state = game().state;
    expect(previewMini({ kind: 'task', task: 'towel', pos: SPOT, booth: null }, state)).toBeNull();
    expect(previewMini({ kind: 'task', task: 'grabBag', pos: SPOT, booth: null }, state)).toBeNull();
    expect(previewMini({ kind: 'search', spot: 2, pos: SPOT }, state)).toBeNull();
  });

  it('gnugga visar rätt antal tryck med och utan handduk', () => {
    const state = game().state;
    expect(previewMini(PLACES.dry!, state)).toMatchObject({ needed: M.dryPressesWithoutTowel });
    state.tasks.towel = true;
    expect(previewMini(PLACES.dry!, state)).toMatchObject({ needed: M.dryPressesWithTowel });
  });

  it('drar ingen slump: duschbåsets generator är orörd hur ofta rutan än ritas', () => {
    const shown = game();
    const untouched = game();
    for (let i = 0; i < 100; i++) {
      for (const target of Object.values(PLACES)) previewMini(target, shown.state);
    }
    for (let booth = 0; booth < 3; booth++) {
      expect(shown.state.showers.booths[booth].rng.next(), `bås ${booth}`).toBe(
        untouched.state.showers.booths[booth].rng.next(),
      );
    }
  });
});

describe('InstructionTutor: instruktionen visas stort första gången', () => {
  const A = 'Håll in GÖR och tryck ◀ ▶ omväxlande';
  const B = 'Håll in GÖR och tryck ▼ i det gröna';

  it('tiden är den som står i planen', () => {
    expect(BIG_INSTRUCTION_SECONDS).toBe(2.5);
  });

  it('en ny instruktion är stor tills den har synts i 2,5 s, därefter liten', () => {
    const tutor = new InstructionTutor();
    let shown = 0;
    for (let i = 0; i < 149; i++) {
      expect(tutor.isBig(A, 1 / 60), `efter ${shown.toFixed(2)} s`).toBe(true);
      shown += 1 / 60;
    }
    for (let i = 0; i < 5; i++) tutor.isBig(A, 1 / 60);
    expect(tutor.isBig(A, 1 / 60)).toBe(false);
    expect(tutor.isBig(A, 1 / 60)).toBe(false);
  });

  it('varje instruktion har sin egen första gång', () => {
    const tutor = new InstructionTutor();
    for (let i = 0; i < 200; i++) tutor.isBig(A, 1 / 60);
    expect(tutor.isBig(A, 1 / 60)).toBe(false);
    expect(tutor.isBig(B, 1 / 60)).toBe(true);
  });

  it('bara tiden den syns räknas: försvinner rutan för tidigt fortsätter den stora texten nästa gång', () => {
    const tutor = new InstructionTutor();
    for (let i = 0; i < 60; i++) tutor.isBig(A, 1 / 60); // 1 s
    // Rutan är borta en lång stund: ingen anropar isBig. Sedan återstår 1,5 s.
    for (let i = 0; i < 85; i++) expect(tutor.isBig(A, 1 / 60)).toBe(true);
    for (let i = 0; i < 10; i++) tutor.isBig(A, 1 / 60);
    expect(tutor.isBig(A, 1 / 60)).toBe(false);
  });

  it('en ny runda börjar om', () => {
    const tutor = new InstructionTutor();
    for (let i = 0; i < 200; i++) tutor.isBig(A, 1 / 60);
    expect(tutor.isBig(A, 1 / 60)).toBe(false);
    tutor.reset();
    expect(tutor.isBig(A, 1 / 60)).toBe(true);
  });

  it('tål skräpvärden som tid', () => {
    const tutor = new InstructionTutor();
    for (const dt of [NaN, -5, Infinity]) expect(tutor.isBig(A, dt)).toBe(true);
    // Ett jättesteg (fliken var dold) räknas som högst en kort stund.
    expect(tutor.isBig(A, 1 / 60)).toBe(true);
  });
});
