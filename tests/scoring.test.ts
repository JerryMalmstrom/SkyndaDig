import { describe, expect, it } from 'vitest';
import { computeScore, wholeSeconds, type RoundStats } from '../src/sim/scoring';

const base: RoundStats = { won: true, timeLeft: 20.3, usedTowel: false, slips: 1, parentCaught: 1 };

describe('wholeSeconds', () => {
  it('avrundar uppåt till hela sekunder, som klockan', () => {
    expect(wholeSeconds(48.3)).toBe(49);
    expect(wholeSeconds(29.999)).toBe(30);
    expect(wholeSeconds(0.2)).toBe(1);
  });

  it('låter jämna sekunder vara, även med flyttalsbrus', () => {
    expect(wholeSeconds(30)).toBe(30);
    expect(wholeSeconds(30 + 1e-12)).toBe(30);
    expect(wholeSeconds(0.1 + 0.2 + 29.7)).toBe(30);
  });

  it('blir aldrig negativ', () => {
    expect(wholeSeconds(0)).toBe(0);
    expect(wholeSeconds(-3.5)).toBe(0);
  });
});

describe('computeScore', () => {
  it('ger noll poäng och noll stjärnor vid förlust', () => {
    expect(computeScore({ ...base, won: false })).toEqual({ points: 0, stars: 0, lines: [] });
  });

  it('ger 10 poäng per sekund som klockan visar', () => {
    const result = computeScore(base);
    expect(result.points).toBe(210);
    expect(result.lines).toEqual([{ label: 'Tid kvar (21 s)', points: 210 }]);
  });

  it('lägger till bonusar som spelaren har förtjänat', () => {
    const result = computeScore({ ...base, usedTowel: true, slips: 0, parentCaught: 0 });
    expect(result.points).toBe(510);
    expect(result.lines.map((line) => line.label)).toEqual([
      'Tid kvar (21 s)',
      'Torkade dig med handduk',
      'Halkade aldrig',
      'Slapp föräldern',
    ]);
  });

  it('delar ut stjärnor efter de sekunder som klockan visar', () => {
    expect(computeScore({ ...base, timeLeft: 3 }).stars).toBe(1);
    expect(computeScore({ ...base, timeLeft: 14 }).stars).toBe(1);
    // 14,2 s visas som 0:15 på klockan och räknas därför som 15.
    expect(computeScore({ ...base, timeLeft: 14.2 }).stars).toBe(2);
    expect(computeScore({ ...base, timeLeft: 15 }).stars).toBe(2);
    expect(computeScore({ ...base, timeLeft: 29 }).stars).toBe(2);
    expect(computeScore({ ...base, timeLeft: 29.999 }).stars).toBe(3);
    expect(computeScore({ ...base, timeLeft: 30 }).stars).toBe(3);
  });
});
