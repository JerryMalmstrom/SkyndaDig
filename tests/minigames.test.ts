import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import type { Direction } from '../src/sim/direction';
import {
  chill,
  createAlternate,
  createBalance,
  createSequence,
  createTiming,
  miniProgress,
  updateMini,
  type BalanceMini,
  type MiniEvent,
  type MiniState,
  type SequenceMini,
  type TimingMini,
} from '../src/sim/minigames';
import { createRng, type Rng } from '../src/sim/rng';

const M = CONFIG.minigames;
const STEPS = [1 / 30, 1 / 60, 1 / 120];
const ALL: readonly Direction[] = ['left', 'right', 'up', 'down'];

/** En generator som inte får användas: bara `balance` drar slump under spelets gång. */
const NO_RNG: Rng = {
  next: () => {
    throw new Error('momentet får inte dra slump');
  },
  range: () => {
    throw new Error('momentet får inte dra slump');
  },
  int: () => {
    throw new Error('momentet får inte dra slump');
  },
  chance: () => {
    throw new Error('momentet får inte dra slump');
  },
  pick: () => {
    throw new Error('momentet får inte dra slump');
  },
  shuffle: () => {
    throw new Error('momentet får inte dra slump');
  },
};

/** Ett tryck: en bildruta utan tid, så att bara trycket påverkar. */
function press(mini: MiniState, direction: Direction, rng: Rng = NO_RNG): MiniEvent[] {
  return updateMini(mini, 0, direction, direction, rng);
}

/** Låter tiden gå utan tryck. */
function wait(mini: MiniState, seconds: number, dt = 1 / 120, rng: Rng = NO_RNG): void {
  const frames = Math.round(seconds / dt);
  for (let i = 0; i < frames; i++) updateMini(mini, dt, null, null, rng);
}

function inTimingZone(mini: TimingMini): boolean {
  return Math.abs(mini.marker - 0.5) <= M.timing.zoneWidth / 2;
}

/** Väntar tills markören är i (eller utanför) det gröna fältet. */
function waitForZone(mini: TimingMini, inside: boolean): void {
  // Först bort från det läge vi vill ha, så att vi inte står precis på kanten.
  for (let i = 0; i < 10_000 && inTimingZone(mini) !== inside; i++) {
    updateMini(mini, 1 / 240, null, null, NO_RNG);
  }
  // Ett par bildrutor in från kanten.
  for (let i = 0; i < 4; i++) updateMini(mini, 1 / 240, null, null, NO_RNG);
  expect(inTimingZone(mini)).toBe(inside);
}

function inBalanceZone(mini: BalanceMini): boolean {
  return Math.abs(mini.level - 0.5) <= M.balance.zoneWidth / 2;
}

/** Styr mot mitten, så som en spelare gör. */
function steer(mini: BalanceMini): Direction | null {
  if (mini.level > 0.52) return 'left';
  if (mini.level < 0.48) return 'right';
  return null;
}

/** En pil som inte är radens nästa. */
function wrongArrow(mini: SequenceMini): Direction {
  const right = mini.rows[mini.row][mini.index];
  return ALL.find((direction) => direction !== right)!;
}

describe('alternate (kränga och gnugga)', () => {
  it('börjar tomt, med det antal tryck som begärs', () => {
    const mini = createAlternate('horizontal', M.undressPresses);
    expect(mini).toEqual({ kind: 'alternate', axis: 'horizontal', count: 0, needed: 12, next: null });
    expect(miniProgress(mini)).toBe(0);
  });

  it('omväxlande tryck räknas och ger step, samma håll två gånger räknas en gång', () => {
    const mini = createAlternate('horizontal', 12);
    expect(press(mini, 'left')).toEqual(['step']);
    expect(mini.count).toBe(1);
    expect(mini.next).toBe('right');
    expect(press(mini, 'left')).toEqual([]);
    expect(mini.count).toBe(1);
    expect(press(mini, 'right')).toEqual(['step']);
    expect(press(mini, 'left')).toEqual(['step']);
    expect(mini.count).toBe(3);
    expect(mini.next).toBe('right');
  });

  it('fel axel räknas inte och ger ingen händelse', () => {
    const mini = createAlternate('horizontal', 12);
    expect(press(mini, 'up')).toEqual([]);
    expect(press(mini, 'down')).toEqual([]);
    expect(mini.count).toBe(0);
    expect(mini.next).toBeNull();

    const vertical = createAlternate('vertical', 8);
    expect(press(vertical, 'left')).toEqual([]);
    expect(press(vertical, 'right')).toEqual([]);
    expect(vertical.count).toBe(0);
    expect(press(vertical, 'up')).toEqual(['step']);
    expect(vertical.next).toBe('down');
    expect(press(vertical, 'down')).toEqual(['step']);
    expect(vertical.count).toBe(2);
  });

  it('första trycket får vara åt vilket håll som helst på axeln', () => {
    for (const first of ['left', 'right'] as const) {
      const mini = createAlternate('horizontal', 12);
      expect(press(mini, first)).toEqual(['step']);
      expect(mini.next).toBe(first === 'left' ? 'right' : 'left');
    }
    for (const first of ['up', 'down'] as const) {
      const mini = createAlternate('vertical', 8);
      expect(press(mini, first)).toEqual(['step']);
      expect(mini.next).toBe(first === 'up' ? 'down' : 'up');
    }
  });

  it('en hållen riktning och tiden som går räknas inte', () => {
    const mini = createAlternate('horizontal', 12);
    for (let i = 0; i < 600; i++) {
      expect(updateMini(mini, 1 / 60, null, 'left', NO_RNG)).toEqual([]);
    }
    expect(mini.count).toBe(0);
  });

  it('klart efter needed tryck, fler tryck ändrar inget', () => {
    const mini = createAlternate('horizontal', 12);
    for (let i = 0; i < 12; i++) {
      expect(miniProgress(mini)).toBeLessThan(1);
      expect(press(mini, i % 2 === 0 ? 'left' : 'right')).toEqual(['step']);
    }
    expect(miniProgress(mini)).toBe(1);
    const done = structuredClone(mini);
    expect(press(mini, 'left')).toEqual([]);
    expect(press(mini, 'right')).toEqual([]);
    expect(mini).toEqual(done);
  });
});

describe('timing (pricka)', () => {
  it('börjar med markören i ena änden, utan träffar', () => {
    expect(createTiming()).toEqual({
      kind: 'timing',
      marker: 0,
      heading: 1,
      hits: 0,
      needed: M.timing.hits,
      blocked: 0,
      armed: true,
    });
  });

  it('markören går 0 → 1 → 0 på två svep', () => {
    const mini = createTiming();
    wait(mini, M.timing.sweepSeconds / 2);
    expect(mini.marker).toBeCloseTo(0.5, 6);
    expect(mini.heading).toBe(1);
    wait(mini, M.timing.sweepSeconds / 2);
    expect(mini.marker).toBeCloseTo(1, 6);
    wait(mini, M.timing.sweepSeconds / 2);
    expect(mini.marker).toBeCloseTo(0.5, 6);
    expect(mini.heading).toBe(-1);
    wait(mini, M.timing.sweepSeconds / 2);
    expect(mini.marker).toBeCloseTo(0, 6);
  });

  it('markören hamnar på samma ställe oavsett steglängd, och lämnar aldrig 0–1', () => {
    const ends = STEPS.map((dt) => {
      const mini = createTiming();
      const frames = Math.round(5 / dt);
      for (let i = 0; i < frames; i++) {
        updateMini(mini, dt, null, null, NO_RNG);
        expect(mini.marker).toBeGreaterThanOrEqual(0);
        expect(mini.marker).toBeLessThanOrEqual(1);
      }
      return mini;
    });
    // 5 s = 6,25 svep: markören är en fjärdedel in på det sjunde, på väg uppåt.
    for (const mini of ends) {
      expect(mini.marker).toBeCloseTo(0.25, 6);
      expect(mini.heading).toBe(1);
    }
  });

  it('ett långt steg över änden tappar ingen tid', () => {
    const mini = createTiming();
    updateMini(mini, M.timing.sweepSeconds * 1.25, null, null, NO_RNG);
    expect(mini.marker).toBeCloseTo(0.75, 9);
    expect(mini.heading).toBe(-1);
    updateMini(mini, M.timing.sweepSeconds * 2, null, null, NO_RNG);
    expect(mini.marker).toBeCloseTo(0.75, 9);
    expect(mini.heading).toBe(-1);
  });

  it('tryck i fältet ger träff', () => {
    const mini = createTiming();
    waitForZone(mini, true);
    expect(press(mini, 'down')).toEqual(['hit']);
    expect(mini.hits).toBe(1);
    expect(mini.blocked).toBe(0);
  });

  it('fältet är 30 % av mätaren, mitt på', () => {
    for (const [marker, expected] of [
      [0.34, 'miss'],
      [0.36, 'hit'],
      [0.5, 'hit'],
      [0.64, 'hit'],
      [0.66, 'miss'],
      [0, 'miss'],
      [1, 'miss'],
    ] as const) {
      const mini = createTiming();
      mini.marker = marker;
      expect(press(mini, 'down'), `markören på ${marker}`).toEqual([expected]);
    }
  });

  it('tryck utanför fältet ger miss och blockering, och tryck under blockeringen ignoreras', () => {
    const mini = createTiming();
    waitForZone(mini, false);
    expect(press(mini, 'down')).toEqual(['miss']);
    expect(mini.hits).toBe(0);
    expect(mini.blocked).toBe(M.timing.missBlock);

    // Under blockeringen räknas varken träff eller miss, och blockeringen förlängs inte.
    waitForZone(mini, true);
    expect(mini.blocked).toBeGreaterThan(0);
    const left = mini.blocked;
    expect(press(mini, 'down')).toEqual([]);
    expect(mini.hits).toBe(0);
    expect(mini.blocked).toBe(left);
  });

  it('blockeringen går över efter missBlock sekunder, och markören rör sig under tiden', () => {
    const mini = createTiming();
    expect(press(mini, 'down')).toEqual(['miss']);
    const before = mini.marker;
    wait(mini, M.timing.missBlock / 2);
    expect(mini.blocked).toBeCloseTo(M.timing.missBlock / 2, 6);
    expect(mini.marker).not.toBeCloseTo(before, 3);
    wait(mini, M.timing.missBlock / 2 + 0.01);
    expect(mini.blocked).toBe(0);
    waitForZone(mini, true);
    expect(press(mini, 'down')).toEqual(['hit']);
  });

  it('en passage genom fältet ger högst en träff: nästa tryck räknas först när markören har lämnat fältet', () => {
    const mini = createTiming();
    waitForZone(mini, true);
    expect(press(mini, 'down')).toEqual(['hit']);
    expect(mini.armed).toBe(false);

    // Fler tryck under samma passage ger varken träff, miss eller blockering.
    for (let i = 0; i < 3; i++) {
      wait(mini, 0.02);
      expect(inTimingZone(mini)).toBe(true);
      expect(press(mini, 'down')).toEqual([]);
    }
    expect(mini.hits).toBe(1);
    expect(mini.blocked).toBe(0);
    expect(mini.armed).toBe(false);

    // När markören har lämnat fältet är momentet laddat igen, och nästa passage ger en träff.
    waitForZone(mini, false);
    expect(mini.armed).toBe(true);
    waitForZone(mini, true);
    expect(press(mini, 'down')).toEqual(['hit']);
    expect(mini.hits).toBe(2);
  });

  it('momentet laddas om även när ett långt steg bär markören ut ur fältet och in igen', () => {
    const mini = createTiming();
    wait(mini, M.timing.sweepSeconds / 2);
    expect(press(mini, 'down')).toEqual(['hit']);
    // Ett helt svep: markören vänder i änden och är tillbaka mitt i fältet.
    updateMini(mini, M.timing.sweepSeconds, null, null, NO_RNG);
    expect(inTimingZone(mini)).toBe(true);
    expect(mini.armed).toBe(true);
    expect(press(mini, 'down')).toEqual(['hit']);
  });

  it('en miss laddar inte ur momentet', () => {
    const mini = createTiming();
    expect(press(mini, 'down')).toEqual(['miss']);
    expect(mini.armed).toBe(true);
  });

  it('andra riktningar gör ingenting', () => {
    const mini = createTiming();
    for (const direction of ['left', 'right', 'up'] as const) {
      expect(press(mini, direction)).toEqual([]);
    }
    expect(mini.hits).toBe(0);
    expect(mini.blocked).toBe(0);
  });

  it('tre träffar gör momentet klart, och markören fortsätter röra sig', () => {
    const mini = createTiming();
    for (let i = 0; i < M.timing.hits; i++) {
      expect(miniProgress(mini)).toBeCloseTo(i / M.timing.hits, 9);
      waitForZone(mini, false);
      waitForZone(mini, true);
      expect(press(mini, 'down')).toEqual(['hit']);
    }
    expect(mini.hits).toBe(3);
    expect(miniProgress(mini)).toBe(1);

    expect(press(mini, 'down')).toEqual([]);
    waitForZone(mini, false);
    expect(press(mini, 'down')).toEqual([]);
    expect(mini.hits).toBe(3);
    expect(mini.blocked).toBe(0);
    const before = mini.marker;
    wait(mini, 0.1);
    expect(mini.marker).not.toBeCloseTo(before, 3);
  });
});

describe('balance (lagom varmt)', () => {
  it('börjar lagom, med ett glidhåll och en tid ur generatorn', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const mini = createBalance(createRng(seed));
      expect(mini.kind).toBe('balance');
      expect(mini.level).toBe(0.5);
      expect(mini.inZone).toBe(0);
      expect(mini.needed).toBe(M.balance.seconds);
      expect([1, -1]).toContain(mini.drift);
      expect(mini.driftLeft).toBeGreaterThanOrEqual(M.balance.driftMin);
      expect(mini.driftLeft).toBeLessThan(M.balance.driftMax);
    }
    expect(createBalance(createRng(4))).toEqual(createBalance(createRng(4)));
  });

  it('glider åt båda håll, och byter håll då och då', () => {
    const starts = new Set<number>();
    for (let seed = 1; seed <= 50; seed++) starts.add(createBalance(createRng(seed)).drift);
    expect(starts.size).toBe(2);

    const rng = createRng(3);
    const mini = createBalance(rng);
    // Så att momentet inte hinner bli klart medan vi tittar.
    mini.needed = 1000;
    const seen = new Set<number>();
    for (let i = 0; i < 60 * 30; i++) {
      updateMini(mini, 1 / 60, null, null, rng);
      seen.add(mini.drift);
      expect(mini.driftLeft).toBeGreaterThan(0);
      expect(mini.driftLeft).toBeLessThan(M.balance.driftMax);
    }
    expect(seen.size).toBe(2);
  });

  it('utan styrning glider temperaturen ut ur fältet', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = createRng(seed);
      const mini = createBalance(rng);
      let left = false;
      for (let i = 0; i < 60 * 30 && !left; i++) {
        updateMini(mini, 1 / 60, null, null, rng);
        left = !inBalanceZone(mini);
      }
      expect(left, `frö ${seed}`).toBe(true);
    }
  });

  it('första glidningen går med driftSpeed åt glidhållet', () => {
    const rng = createRng(11);
    const mini = createBalance(rng);
    const drift = mini.drift;
    wait(mini, 0.5, 1 / 100, rng);
    expect(mini.level).toBeCloseTo(0.5 + drift * M.balance.driftSpeed * 0.5, 6);
  });

  it('vänster gör det kallare och höger varmare, med steerSpeed', () => {
    for (const [held, sign] of [
      ['left', -1],
      ['right', 1],
    ] as const) {
      const rng = createRng(11);
      const mini = createBalance(rng);
      const drift = mini.drift;
      for (let i = 0; i < 25; i++) updateMini(mini, 1 / 100, null, held, rng);
      const speed = drift * M.balance.driftSpeed + sign * M.balance.steerSpeed;
      expect(mini.level).toBeCloseTo(0.5 + speed * 0.25, 6);
    }
    // Upp och ned styr inte.
    const rng = createRng(11);
    const mini = createBalance(rng);
    const drift = mini.drift;
    for (let i = 0; i < 25; i++) updateMini(mini, 1 / 100, 'up', 'up', rng);
    expect(mini.level).toBeCloseTo(0.5 + drift * M.balance.driftSpeed * 0.25, 6);
  });

  it('med rätt styrning hålls temperaturen kvar i fältet', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = createRng(seed);
      const mini = createBalance(rng);
      for (let i = 0; i < 60 * 5; i++) {
        updateMini(mini, 1 / 60, null, steer(mini), rng);
        expect(inBalanceZone(mini), `frö ${seed}`).toBe(true);
      }
    }
  });

  it('tiden i fältet räknas bara där', () => {
    const rng = createRng(5);
    const mini = createBalance(rng);
    // Håll temperaturen i den varma änden: där räknas ingen tid.
    wait(mini, 0.2, 1 / 60, rng);
    for (let i = 0; i < 60; i++) updateMini(mini, 1 / 60, null, 'right', rng);
    expect(inBalanceZone(mini)).toBe(false);
    const before = mini.inZone;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(1.2);
    for (let i = 0; i < 60 * 5; i++) {
      updateMini(mini, 1 / 60, null, 'right', rng);
      expect(inBalanceZone(mini)).toBe(false);
    }
    expect(mini.inZone).toBe(before);
    expect(miniProgress(mini)).toBeCloseTo(before / M.balance.seconds, 9);

    // Tillbaka i fältet går tiden igen, i takt med klockan.
    for (let i = 0; i < 600 && !inBalanceZone(mini); i++) updateMini(mini, 1 / 60, null, steer(mini), rng);
    for (let i = 0; i < 4; i++) updateMini(mini, 1 / 60, null, steer(mini), rng);
    const start = mini.inZone;
    for (let i = 0; i < 60; i++) updateMini(mini, 1 / 60, null, steer(mini), rng);
    expect(mini.inZone - start).toBeCloseTo(1, 6);
  });

  it('momentet blir klart efter seconds i fältet, och ger inga händelser', () => {
    const rng = createRng(8);
    const mini = createBalance(rng);
    let elapsed = 0;
    let last = 0;
    while (miniProgress(mini) < 1 && elapsed < 60) {
      expect(updateMini(mini, 1 / 60, null, steer(mini), rng)).toEqual([]);
      elapsed += 1 / 60;
      expect(miniProgress(mini)).toBeGreaterThanOrEqual(last);
      last = miniProgress(mini);
    }
    expect(miniProgress(mini)).toBe(1);
    expect(mini.inZone).toBe(M.balance.seconds);
    // Med styrning hela vägen tar det precis så lång tid som krävs.
    expect(elapsed).toBeCloseTo(M.balance.seconds, 1);
  });

  it('samma frö och samma styrning ger samma förlopp vid 1/30, 1/60 och 1/120', () => {
    // Styrningen är ett skript i tiden, så att den inte beror på steglängden.
    const script = (t: number): Direction | null => {
      const phase = Math.floor(t / 0.5) % 4;
      return phase === 0 ? 'left' : phase === 2 ? 'right' : null;
    };
    for (const seed of [1, 2, 3, 17, 99]) {
      const runs = STEPS.map((dt) => {
        const rng = createRng(seed);
        const mini = createBalance(rng);
        const samples: { level: number; inZone: number; drift: number }[] = [];
        const perSample = Math.round(0.5 / dt);
        // Fem sekunder: kortare än seconds, så att momentet inte hinner bli klart.
        for (let frame = 0; frame < perSample * 10; frame++) {
          updateMini(mini, dt, null, script(frame * dt + 1e-9), rng);
          if ((frame + 1) % perSample === 0) {
            samples.push({ level: mini.level, inZone: mini.inZone, drift: mini.drift });
          }
        }
        return samples;
      });
      expect(runs[0].length).toBe(10);
      for (const run of runs.slice(1)) {
        for (let i = 0; i < run.length; i++) {
          expect(Math.abs(run[i].level - runs[0][i].level), `frö ${seed}, prov ${i}`).toBeLessThan(0.02);
          expect(Math.abs(run[i].inZone - runs[0][i].inZone), `frö ${seed}, prov ${i}`).toBeLessThan(0.02);
        }
      }
      // Förloppet ska vara värt att jämföra: temperaturen har rört sig.
      expect(new Set(runs[0].map((sample) => sample.level.toFixed(2))).size).toBeGreaterThan(3);
    }
  });

  it('ett långt steg över flera glidbyten ger samma förlopp som många korta', () => {
    const long = createRng(21);
    const short = createRng(21);
    const a = createBalance(long);
    const b = createBalance(short);
    updateMini(a, 4, null, null, long);
    for (let i = 0; i < 4000; i++) updateMini(b, 1 / 1000, null, null, short);
    expect(a.level).toBeCloseTo(b.level, 6);
    expect(a.inZone).toBeCloseTo(b.inZone, 6);
    expect(a.drift).toBe(b.drift);
    expect(a.driftLeft).toBeCloseTo(b.driftLeft, 6);
  });

  it('chill flyttar temperaturen till den kalla änden och behåller tiden i fältet', () => {
    const rng = createRng(6);
    const mini = createBalance(rng);
    for (let i = 0; i < 120; i++) updateMini(mini, 1 / 60, null, steer(mini), rng);
    const inZone = mini.inZone;
    expect(inZone).toBeGreaterThan(1);
    chill(mini);
    expect(mini.level).toBe(0);
    expect(mini.inZone).toBe(inZone);
    // Därifrån går det att styra tillbaka: man kan aldrig misslyckas helt.
    let elapsed = 0;
    while (!inBalanceZone(mini) && elapsed < 5) {
      updateMini(mini, 1 / 60, null, 'right', rng);
      elapsed += 1 / 60;
    }
    expect(inBalanceZone(mini)).toBe(true);
    expect(elapsed).toBeLessThan(1.5);
  });

  it('level lämnar aldrig 0–1', () => {
    for (const held of ['left', 'right', null] as const) {
      for (const dt of [...STEPS, 0.1]) {
        const rng = createRng(13);
        const mini = createBalance(rng);
        mini.needed = 1000;
        const frames = Math.round(20 / dt);
        for (let i = 0; i < frames; i++) {
          updateMini(mini, dt, null, held, rng);
          expect(mini.level).toBeGreaterThanOrEqual(0);
          expect(mini.level).toBeLessThanOrEqual(1);
        }
      }
    }
    const rng = createRng(13);
    const mini = createBalance(rng);
    for (let i = 0; i < 120; i++) updateMini(mini, 1 / 60, null, 'left', rng);
    expect(mini.level).toBe(0);
    chill(mini);
    expect(mini.level).toBe(0);
  });
});

describe('sequence (rätt ordning)', () => {
  it('har tre rader med tre pilar var och börjar på den första', () => {
    const mini = createSequence(createRng(1));
    expect(mini.kind).toBe('sequence');
    expect(mini.row).toBe(0);
    expect(mini.index).toBe(0);
    expect(mini.rows.length).toBe(M.sequence.rows);
    for (const row of mini.rows) {
      expect(row.length).toBe(M.sequence.length);
      for (const arrow of row) expect(ALL).toContain(arrow);
    }
  });

  it('rätt pilar i ordning klarar raden: step per pil och dessutom hit när raden är klar', () => {
    const mini = createSequence(createRng(2));
    expect(press(mini, mini.rows[0][0])).toEqual(['step']);
    expect(mini.index).toBe(1);
    expect(press(mini, mini.rows[0][1])).toEqual(['step']);
    expect(mini.index).toBe(2);
    expect(press(mini, mini.rows[0][2])).toEqual(['step', 'hit']);
    expect(mini.row).toBe(1);
    expect(mini.index).toBe(0);
    expect(miniProgress(mini)).toBeCloseTo(1 / 3, 9);
  });

  it('fel pil ger miss och börjar om raden, men inte tidigare rader', () => {
    const mini = createSequence(createRng(2));
    for (const arrow of mini.rows[0]) press(mini, arrow);
    press(mini, mini.rows[1][0]);
    press(mini, mini.rows[1][1]);
    expect(mini.row).toBe(1);
    expect(mini.index).toBe(2);

    expect(press(mini, wrongArrow(mini))).toEqual(['miss']);
    expect(mini.row).toBe(1);
    expect(mini.index).toBe(0);
    expect(miniProgress(mini)).toBeCloseTo(1 / 3, 9);

    // Fel på radens första pil kostar inget mer än händelsen.
    expect(press(mini, wrongArrow(mini))).toEqual(['miss']);
    expect(mini.row).toBe(1);
    expect(mini.index).toBe(0);

    // Och raden går att klara efteråt: fel kostar bara tid.
    for (const arrow of mini.rows[1]) press(mini, arrow);
    expect(mini.row).toBe(2);
  });

  it('utan tryck händer ingenting', () => {
    const mini = createSequence(createRng(2));
    const before = structuredClone(mini);
    for (let i = 0; i < 100; i++) {
      expect(updateMini(mini, 1 / 60, null, mini.rows[0][0], NO_RNG)).toEqual([]);
    }
    expect(mini).toEqual(before);
  });

  it('alla rader i ordning gör momentet klart', () => {
    const mini = createSequence(createRng(3));
    const events: MiniEvent[] = [];
    for (const row of mini.rows) {
      for (const arrow of row) {
        expect(miniProgress(mini)).toBeLessThan(1);
        events.push(...press(mini, arrow));
      }
    }
    expect(miniProgress(mini)).toBe(1);
    expect(mini.row).toBe(M.sequence.rows);
    expect(events.filter((event) => event === 'step').length).toBe(9);
    expect(events.filter((event) => event === 'hit').length).toBe(3);
    expect(events).not.toContain('miss');
  });

  it('samma frö ger samma rader, och olika frön ger inte alla samma', () => {
    expect(createSequence(createRng(7))).toEqual(createSequence(createRng(7)));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      seen.add(JSON.stringify(createSequence(createRng(seed)).rows));
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it('ingen rad har två likadana pilar i följd, och alla fyra pilar förekommer', () => {
    const used = new Set<Direction>();
    for (let seed = 1; seed <= 300; seed++) {
      for (const row of createSequence(createRng(seed)).rows) {
        for (let i = 0; i < row.length; i++) {
          used.add(row[i]);
          if (i > 0) expect(row[i], `frö ${seed}`).not.toBe(row[i - 1]);
        }
      }
    }
    expect([...used].sort()).toEqual([...ALL].sort());
  });
});

describe('miniProgress', () => {
  it('går från 0 till 1 och minskar aldrig, utom vid fel pil i sequence', () => {
    const alternate = createAlternate('vertical', M.dryPressesWithoutTowel);
    let last = miniProgress(alternate);
    expect(last).toBe(0);
    for (let i = 0; i < 60; i++) {
      // Blandat rätt och fel: var tredje tryck är åt samma håll som det förra eller på fel axel.
      const direction = (['up', 'down', 'down', 'left'] as const)[i % 4];
      press(alternate, direction);
      expect(miniProgress(alternate)).toBeGreaterThanOrEqual(last);
      last = miniProgress(alternate);
    }
    expect(last).toBe(1);

    const timing = createTiming();
    last = miniProgress(timing);
    expect(last).toBe(0);
    for (let i = 0; i < 60 * 20; i++) {
      // Trycker blint fem gånger i sekunden: både träffar och missar.
      const pressed = i % 12 === 0 ? 'down' : null;
      updateMini(timing, 1 / 60, pressed, pressed, NO_RNG);
      expect(miniProgress(timing)).toBeGreaterThanOrEqual(last);
      last = miniProgress(timing);
    }
    expect(last).toBe(1);

    const rng = createRng(31);
    const balance = createBalance(rng);
    last = miniProgress(balance);
    expect(last).toBe(0);
    for (let i = 0; i < 60 * 20; i++) {
      // Slarvig styrning och ett kallt avbrott mitt i.
      if (i === 200) chill(balance);
      updateMini(balance, 1 / 60, null, i % 90 < 60 ? steer(balance) : null, rng);
      expect(miniProgress(balance)).toBeGreaterThanOrEqual(last);
      last = miniProgress(balance);
    }
    expect(last).toBe(1);

    const sequence = createSequence(createRng(31));
    expect(miniProgress(sequence)).toBe(0);
    press(sequence, sequence.rows[0][0]);
    const before = miniProgress(sequence);
    expect(before).toBeCloseTo(1 / 9, 9);
    press(sequence, wrongArrow(sequence));
    expect(miniProgress(sequence)).toBeLessThan(before);
    last = miniProgress(sequence);
    for (const row of sequence.rows) {
      for (const arrow of row) {
        press(sequence, arrow);
        expect(miniProgress(sequence)).toBeGreaterThan(last);
        last = miniProgress(sequence);
      }
    }
    expect(last).toBe(1);
  });

  it('blir aldrig större än 1', () => {
    const alternate = createAlternate('horizontal', 4);
    alternate.count = 9;
    expect(miniProgress(alternate)).toBe(1);
    const timing = createTiming();
    timing.hits = 7;
    expect(miniProgress(timing)).toBe(1);
    const balance = createBalance(createRng(1));
    balance.inZone = 99;
    expect(miniProgress(balance)).toBe(1);
  });
});

describe('ett klart moment', () => {
  function finish(mini: MiniState, rng: Rng): void {
    if (mini.kind === 'alternate') {
      const [a, b] = mini.axis === 'horizontal' ? (['left', 'right'] as const) : (['up', 'down'] as const);
      for (let i = 0; i < mini.needed; i++) press(mini, i % 2 === 0 ? a : b);
    } else if (mini.kind === 'timing') {
      for (let i = 0; i < 20 && mini.hits < mini.needed; i++) {
        waitForZone(mini, false);
        waitForZone(mini, true);
        press(mini, 'down');
      }
    } else if (mini.kind === 'balance') {
      for (let i = 0; i < 60 * 30 && miniProgress(mini) < 1; i++) {
        updateMini(mini, 1 / 60, null, steer(mini), rng);
      }
    } else {
      for (const row of mini.rows) for (const arrow of row) press(mini, arrow);
    }
    expect(miniProgress(mini)).toBe(1);
  }

  it('ger inga fler händelser och ändras inte av fler tryck', () => {
    const rng = createRng(41);
    const minis: MiniState[] = [
      createAlternate('horizontal', M.undressPresses),
      createAlternate('vertical', M.dryPressesWithTowel),
      createTiming(),
      createBalance(rng),
      createSequence(createRng(42)),
    ];
    for (const mini of minis) {
      finish(mini, rng);
      const done = structuredClone(mini);
      for (let frame = 0; frame < 240; frame++) {
        const direction = ALL[frame % 4];
        const pressed = frame % 2 === 0 ? direction : null;
        expect(updateMini(mini, 1 / 60, pressed, direction, rng), mini.kind).toEqual([]);
        expect(miniProgress(mini)).toBe(1);
      }
      if (mini.kind === 'timing') {
        // Markören rör sig vidare, och laddningen följer den; allt annat står kvar.
        const still = { marker: 0, heading: 1, armed: true };
        expect({ ...mini, ...still }).toEqual({ ...done, ...still });
      } else {
        expect(mini).toEqual(done);
      }
    }
  });
});
