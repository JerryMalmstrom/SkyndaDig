import { CONFIG } from '../config';

export interface RoundStats {
  won: boolean;
  timeLeft: number;
  usedTowel: boolean;
  slips: number;
  parentCaught: number;
}

export interface ScoreLine {
  label: string;
  points: number;
}

export interface ScoreResult {
  points: number;
  stars: number;
  lines: ScoreLine[];
}

/**
 * Hela sekunder kvar, avrundat uppåt. Klockan och poängen använder samma tal,
 * så att resultatet aldrig säger något annat än det klockan visade.
 */
export function wholeSeconds(t: number): number {
  return Math.max(0, Math.ceil(t - 1e-9));
}

export function computeScore(stats: RoundStats): ScoreResult {
  if (!stats.won) return { points: 0, stars: 0, lines: [] };

  const c = CONFIG.scoring;
  const seconds = wholeSeconds(stats.timeLeft);
  const lines: ScoreLine[] = [{ label: `Tid kvar (${seconds} s)`, points: seconds * c.perSecond }];
  if (stats.usedTowel) lines.push({ label: 'Torkade dig med handduk', points: c.towelBonus });
  if (stats.slips === 0) lines.push({ label: 'Halkade aldrig', points: c.noSlipBonus });
  if (stats.parentCaught === 0) lines.push({ label: 'Slapp föräldern', points: c.noParentBonus });

  const points = lines.reduce((sum, line) => sum + line.points, 0);
  const stars = seconds >= c.threeStarSeconds ? 3 : seconds >= c.twoStarSeconds ? 2 : 1;
  return { points, stars, lines };
}
