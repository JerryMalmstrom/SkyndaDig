import { describe, expect, it } from 'vitest';
import { computeScore, type RoundStats } from '../src/sim/scoring';

const base: RoundStats = { won: true, timeLeft: 20.9, usedTowel: false, slips: 1, parentCaught: 1 };

describe('computeScore', () => {
  it('ger noll poäng och noll stjärnor vid förlust', () => {
    expect(computeScore({ ...base, won: false })).toEqual({ points: 0, stars: 0, lines: [] });
  });

  it('ger 10 poäng per hel sekund kvar', () => {
    const result = computeScore(base);
    expect(result.points).toBe(200);
    expect(result.lines).toEqual([{ label: 'Tid kvar (20 s)', points: 200 }]);
  });

  it('lägger till bonusar som spelaren har förtjänat', () => {
    const result = computeScore({ ...base, usedTowel: true, slips: 0, parentCaught: 0 });
    expect(result.points).toBe(500);
    expect(result.lines.map((line) => line.label)).toEqual([
      'Tid kvar (20 s)',
      'Torkade dig med handduk',
      'Halkade aldrig',
      'Slapp föräldern',
    ]);
  });

  it('delar ut stjärnor efter tid kvar', () => {
    expect(computeScore({ ...base, timeLeft: 3 }).stars).toBe(1);
    expect(computeScore({ ...base, timeLeft: 14.9 }).stars).toBe(1);
    expect(computeScore({ ...base, timeLeft: 15 }).stars).toBe(2);
    expect(computeScore({ ...base, timeLeft: 30 }).stars).toBe(3);
  });
});
