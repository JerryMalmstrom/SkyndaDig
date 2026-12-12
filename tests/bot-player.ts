import { CONFIG } from '../src/config';
import { Game, findAction, type GameState, type Phase } from '../src/sim/game';
import { dist } from '../src/sim/geometry';
import { guideTarget } from '../src/sim/guide';
import { BAG, HIDING_SPOTS, SHOWER_ZONE_X } from '../src/sim/layout';
import { nextRequiredTask } from '../src/sim/tasks';
import type { InputState, Vec2 } from '../src/sim/types';

// En enkel bot som spelar hela rundor med riktiga hinder. Den följer pilen (guideTarget),
// håller in handlingsknappen när rätt sak går att göra, letar strumpan när den behövs och
// väntar när duscharna är upptagna. Den bryr sig varken om pölar, föräldern eller pratkvarnen.
// Handduken är frivillig och hämtas bara om boten får valet `fetchTowel`.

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

export interface BotOptions {
  /**
   * Hämtar handduken ur väskan före duschen. Handduken är frivillig, så utan det här valet
   * spelar boten aldrig en runda i klädläget `towel`.
   */
  fetchTowel?: boolean;
}

export function botInput(s: GameState, options: BotOptions = {}): InputState {
  const next = nextRequiredTask(s.tasks);
  const action = findAction(s);

  // Valet att hämta handduken: en omväg till väskan när det är dags att duscha.
  if (options.fetchTowel && next === 'shower' && !s.tasks.towel) {
    if (action?.kind === 'task' && action.task === 'towel') return HOLD;
    return walkToward(s.player.pos, BAG);
  }

  if (next === 'dress' && !s.sock.found) {
    if (action?.kind === 'search') return HOLD;
    const spot = nearestUnsearchedSpot(s);
    return spot ? walkToward(s.player.pos, spot) : STAND_STILL;
  }
  if (action?.kind === 'task' && action.task === next) return HOLD;

  // Ingen pil betyder att alla duschar är upptagna: vänta i duschdelen.
  return walkToward(s.player.pos, guideTarget(s) ?? GATE_SHOWER);
}

export interface RoundResult {
  phase: Phase;
  frames: number;
  state: GameState;
}

/**
 * Spelar en hel runda med boten.
 * @param eachFrame Anropas efter varje uppdatering, t.ex. för att granska det som ritas.
 * @param options Botens val, t.ex. att hämta handduken.
 */
export function playRound(
  seed: number,
  dt: number,
  eachFrame?: (state: GameState, frame: number) => void,
  options: BotOptions = {},
): RoundResult {
  const game = new Game();
  game.start(seed);
  // Klockan ska själv avsluta rundan efter 90 s. Några bilders marginal för flyttalsbrus.
  const maxFrames = Math.ceil(CONFIG.roundSeconds / dt) + 5;
  let frames = 0;
  while (game.state.phase === 'playing' && frames < maxFrames) {
    game.update(dt, botInput(game.state, options));
    frames++;
    eachFrame?.(game.state, frames);
  }
  return { phase: game.state.phase, frames, state: game.state };
}
