import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game, findAction, type GameState, type Phase } from '../src/sim/game';
import { dist } from '../src/sim/geometry';
import { guideTarget } from '../src/sim/guide';
import { HIDING_SPOTS, SHOWER_ZONE_X } from '../src/sim/layout';
import { nextRequiredTask } from '../src/sim/tasks';
import type { InputState, Vec2 } from '../src/sim/types';

// En enkel bot som spelar hela rundor med riktiga hinder. Den följer pilen (guideTarget),
// håller in handlingsknappen när rätt sak går att göra, letar strumpan när den behövs och
// väntar när duscharna är upptagna. Den bryr sig varken om pölar, föräldern eller pratkvarnen.

// Öppningen i skiljeväggen mot duschdelen: en punkt på var sida.
const GATE_MAIN: Vec2 = { x: 3.2, z: 2.6 };
const GATE_SHOWER: Vec2 = { x: 4.8, z: 2.6 };

const STAND_STILL: InputState = { moveX: 0, moveZ: 0, action: false };
const HOLD: InputState = { moveX: 0, moveZ: 0, action: true };

/** Punkten boten ska gå mot just nu för att nå `target` utan att gå in i skiljeväggen. */
function steerPoint(pos: Vec2, target: Vec2): Vec2 {
  const targetInShowers = target.x >= SHOWER_ZONE_X;
  const inMain = pos.x < 3.5;
  const inShowers = pos.x > 4.5;
  if (targetInShowers ? inShowers : inMain) return target;
  const near = targetInShowers ? GATE_MAIN : GATE_SHOWER;
  const far = targetInShowers ? GATE_SHOWER : GATE_MAIN;
  // Mitt i öppningen eller i höjd med den: rakt igenom. Annars först till öppningen.
  const inGap = !inMain && !inShowers;
  return inGap || Math.abs(pos.z - near.z) < 0.3 ? far : near;
}

function walkToward(pos: Vec2, target: Vec2): InputState {
  const point = steerPoint(pos, target);
  const dx = point.x - pos.x;
  const dz = point.z - pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.1) return STAND_STILL;
  return { moveX: dx / d, moveZ: dz / d, action: false };
}

function nearestUnsearchedSpot(s: GameState): Vec2 | null {
  let best: Vec2 | null = null;
  HIDING_SPOTS.forEach((spot, i) => {
    if (s.sock.searched[i]) return;
    if (best === null || dist(s.player.pos, spot.pos) < dist(s.player.pos, best)) best = spot.pos;
  });
  return best;
}

function botInput(s: GameState): InputState {
  const next = nextRequiredTask(s.tasks);
  const action = findAction(s);

  if (next === 'dress' && !s.sock.found) {
    if (action?.kind === 'search') return HOLD;
    const spot = nearestUnsearchedSpot(s);
    return spot ? walkToward(s.player.pos, spot) : STAND_STILL;
  }
  if (action?.kind === 'task' && action.task === next) return HOLD;

  // Ingen pil betyder att alla duschar är upptagna: vänta i duschdelen.
  return walkToward(s.player.pos, guideTarget(s) ?? GATE_SHOWER);
}

interface RoundResult {
  phase: Phase;
  frames: number;
  state: GameState;
}

function playRound(seed: number, dt: number): RoundResult {
  const game = new Game();
  game.start(seed);
  // Klockan ska själv avsluta rundan efter 90 s. Några bilders marginal för flyttalsbrus.
  const maxFrames = Math.ceil(CONFIG.roundSeconds / dt) + 5;
  let frames = 0;
  while (game.state.phase === 'playing' && frames < maxFrames) {
    game.update(dt, botInput(game.state));
    frames++;
  }
  return { phase: game.state.phase, frames, state: game.state };
}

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
