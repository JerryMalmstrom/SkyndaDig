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
