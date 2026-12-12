import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { directionOf, type Direction } from '../src/sim/direction';
import type { GameEvent } from '../src/sim/game';
import type { MiniKind } from '../src/sim/minigames';
import { BOT_PRESS_SECONDS, playRound } from './bot-player';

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

  it('en bot som hämtar handduken gör det före duschen och vinner ändå de flesta rundorna', () => {
    let wins = 0;
    for (const seed of SEEDS) {
      let showeredWithoutTowel = false;
      const { phase, state } = playRound(
        seed,
        1 / 30,
        (s) => {
          if (s.player.inBooth !== null && !s.tasks.towel) showeredWithoutTowel = true;
        },
        { fetchTowel: true },
      );
      expect(['won', 'lost'], `frö ${seed}`).toContain(phase);
      expect(showeredWithoutTowel, `frö ${seed}`).toBe(false);
      expect(state.player.inBooth).toBeNull();
      if (state.tasks.shower) expect(state.tasks.towel, `frö ${seed}`).toBe(true);
      if (phase === 'won') wins++;
    }
    expect(wins / SEEDS.length).toBeGreaterThanOrEqual(0.8);
  });

  it('utan valet hämtar boten aldrig handduken', () => {
    for (const seed of SEEDS) expect(playRound(seed, 1 / 30).state.tasks.towel, `frö ${seed}`).toBe(false);
  });

  // Balansmålet för momenten: en bot i mänsklig takt ska ha gott om tid över. Når den inte
  // hit ska talen i CONFIG.minigames ändras, inte botens skicklighet eller rundans längd.
  it('balansen: boten vinner minst 95 % av 100 rundor och har i median minst 25 s kvar', () => {
    const left: number[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const { phase, state } = playRound(seed, 1 / 60);
      left.push(phase === 'won' ? state.timeLeft : 0);
    }
    left.sort((a, b) => a - b);
    expect(left.filter((seconds) => seconds > 0).length).toBeGreaterThanOrEqual(95);
    expect((left[49] + left[50]) / 2).toBeGreaterThanOrEqual(25);
  });

  describe('boten spelar momenten i mänsklig takt', () => {
    interface Sample {
      /** Tiden då bildrutan började. */
      t: number;
      action: boolean;
      direction: Direction | null;
      /** Momentet som pågick när boten valde inmatningen (det den såg). */
      mini: MiniKind | null;
    }

    function record(seed: number, dt: number, fetchTowel: boolean): { samples: Sample[]; events: GameEvent[] } {
      const samples: Sample[] = [];
      const events: GameEvent[] = [];
      let seenMini: MiniKind | null = null;
      playRound(
        seed,
        dt,
        (state, _frame, input) => {
          samples.push({
            t: state.elapsed - dt,
            action: input.action,
            direction: directionOf(input),
            mini: seenMini,
          });
          events.push(...state.events);
          seenMini = state.action.mini?.kind ?? null;
        },
        { fetchTowel },
      );
      return { samples, events };
    }

    interface Press {
      start: number;
      /** Hur länge riktningen hölls ned. */
      seconds: number;
      /** Sant om trycket avbröts av att boten släppte knappen eller rundan tog slut. */
      cut: boolean;
      mini: MiniKind | null;
    }

    /** Trycken boten gjorde med knappen inne: varje sammanhängande följd av samma riktning. */
    function presses(samples: Sample[], dt: number): Press[] {
      const result: Press[] = [];
      samples.forEach((sample, i) => {
        if (!sample.action || sample.direction === null) return;
        const previous = samples[i - 1];
        const continues = previous?.action === true && previous.direction === sample.direction;
        if (continues) {
          result[result.length - 1].seconds += dt;
        } else {
          result.push({ start: sample.t, seconds: dt, cut: false, mini: sample.mini });
        }
        const next = samples[i + 1];
        if (next === undefined || !next.action) result[result.length - 1].cut = true;
      });
      return result;
    }

    const TOLERANCE = 1e-6;
    const ROUNDS: readonly [string, number][] = [
      ['1/30', 1 / 30],
      ['1/60', 1 / 60],
      ['1/144', 1 / 144],
    ];

    it.each(ROUNDS)('trycker aldrig oftare än fem gånger per sekund (dt %s)', (_, dt) => {
      let total = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        for (const fetchTowel of [false, true]) {
          const { samples } = record(seed, dt, fetchTowel);
          const all = presses(samples, dt);
          total += all.length;
          all.forEach((press, i) => {
            const where = `frö ${seed}, t ${press.start.toFixed(2)}`;
            // Ett tryck varar minst 0,1 s …
            if (!press.cut) expect(press.seconds, where).toBeGreaterThanOrEqual(BOT_PRESS_SECONDS - TOLERANCE);
            const next = all[i + 1];
            if (next === undefined) return;
            const gap = next.start - (press.start + press.seconds);
            // … och följs av minst 0,1 s neutralt läge, om boten inte gick däremellan.
            const walkedBetween = samples.some((s) => s.t > press.start && s.t < next.start && !s.action);
            if (!walkedBetween) {
              expect(gap, where).toBeGreaterThanOrEqual(BOT_PRESS_SECONDS - TOLERANCE);
              expect(next.start - press.start, where).toBeGreaterThanOrEqual(0.2 - TOLERANCE);
            }
          });
          // Aldrig fler än fem tryck som börjar inom samma sekund.
          all.forEach((press, i) => {
            const within = all.filter((other, j) => j >= i && other.start < press.start + 1 - TOLERANCE);
            expect(within.length, `frö ${seed}, t ${press.start.toFixed(2)}`).toBeLessThanOrEqual(5);
          });
        }
      }
      // Rundorna innehöll verkligen tryck: minst utrustningen, torkningen och kläderna.
      expect(total).toBeGreaterThan(16 * 30);
    });

    it('takten är den som står i specen', () => {
      expect(BOT_PRESS_SECONDS).toBe(0.1);
    });

    it('boten spelar alla fyra sorters moment och trycker bara riktningar i dem', () => {
      const kinds = new Set<MiniKind>();
      for (const seed of [1, 2, 3]) {
        const { samples, events } = record(seed, 1 / 60, false);
        for (const press of presses(samples, 1 / 60)) {
          // Ett tryck börjar bara när boten ser ett moment: aldrig i en håll in-uppgift.
          expect(press.mini, `frö ${seed}, t ${press.start.toFixed(2)}`).not.toBeNull();
          kinds.add(press.mini!);
        }
        // Momenten gav händelser: räknade tryck och träffar.
        expect(events.filter((e) => e.type === 'miniStep').length).toBeGreaterThanOrEqual(
          CONFIG.minigames.undressPresses,
        );
        expect(events.filter((e) => e.type === 'miniHit').length).toBeGreaterThanOrEqual(1);
      }
      expect([...kinds].sort()).toEqual(['alternate', 'balance', 'sequence', 'timing']);
    });

    it('boten håller knappen inne genom hela momentet', () => {
      // Momentet avbryts bara av det som händer i rummet (halka, bli påkommen), aldrig av att
      // boten själv släpper knappen: så länge den ser ett moment håller den knappen inne.
      let inMoment = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        for (const fetchTowel of [false, true]) {
          for (const sample of record(seed, 1 / 60, fetchTowel).samples) {
            if (sample.mini === null) continue;
            inMoment++;
            expect(sample.action, `frö ${seed}, t ${sample.t.toFixed(2)}`).toBe(true);
          }
        }
      }
      expect(inMoment).toBeGreaterThan(16 * 60 * 10);
    });
  });
});
