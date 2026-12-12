import { CONFIG } from '../src/config';
import type { Direction } from '../src/sim/direction';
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
//
// Momenten spelar den som en människa, utan att fuska: den läser bara det spelaren ser i
// momentrutan (`state.action.mini`) och klockan, trycker högst fem gånger i sekunden och
// reagerar med fördröjning på det som rör sig. Därför har den ett eget minne, och en ny bot
// skapas för varje runda.

/** Botens takt: ett tryck varar minst så här länge och följs av lika lång vila. */
export const BOT_PRESS_SECONDS = 0.1;
/** Tiden från att boten ser något tills den hinner göra något åt det. */
export const BOT_REACTION_SECONDS = 0.15;
/** Lagom varmt: boten styr mot mitten när temperaturen är utanför mittersta delen (20 %). */
const BOT_CALM_BAND = 0.2;
/** Marginal för flyttalsbrus när tider jämförs. */
const EPSILON = 1e-9;

const MOVES: Record<Direction, { moveX: number; moveZ: number }> = {
  left: { moveX: -1, moveZ: 0 },
  right: { moveX: 1, moveZ: 0 },
  up: { moveX: 0, moveZ: -1 },
  down: { moveX: 0, moveZ: 1 },
};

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

/** Vad boten vill göra just nu, bortsett från riktningarna i ett moment. */
function plan(s: GameState, options: BotOptions): InputState {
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

export interface Bot {
  /** Inmatningen för nästa bildruta. Anropas en gång per bildruta, i ordning. */
  input(state: GameState): InputState;
}

/** En bot med eget minne. Skapa en ny för varje runda. */
export function createBot(options: BotOptions = {}): Bot {
  // Fingret: riktningen som hålls ned och sedan när, och när den senast släpptes.
  let held: Direction | null = null;
  let heldSince = 0;
  let releasedAt = -Infinity;
  // Det boten minns av momentet den spelar. Nollställs när momentet byts.
  let playing: string | null = null;
  /** Pricka: såg markören i fältet förra bildrutan, och när trycket som följer är dags. */
  let markerWasInZone = false;
  let pressDue: number | null = null;
  /** Lagom varmt: det boten har sett, så att den kan handla på det med fördröjning. */
  let seen: { at: number; level: number }[] = [];

  /**
   * Flyttar fingret mot `wanted` i mänsklig takt och svarar med riktningen som hålls ned.
   * Ett tryck varar minst BOT_PRESS_SECONDS och följs av minst lika lång vila.
   * @param sustain Sant om riktningen ska hållas kvar så länge den är önskad (styrning),
   *   falskt om den ska släppas direkt (ett tryck).
   */
  function finger(wanted: Direction | null, now: number, sustain: boolean): Direction | null {
    if (held !== null) {
      const pressedLongEnough = now >= heldSince + BOT_PRESS_SECONDS - EPSILON;
      if (!pressedLongEnough || (sustain && wanted === held)) return held;
      held = null;
      releasedAt = now;
      return null;
    }
    if (wanted !== null && now >= releasedAt + BOT_PRESS_SECONDS - EPSILON) {
      held = wanted;
      heldSince = now;
    }
    return held;
  }

  /** Riktningen boten vill trycka i momentet, utifrån det som syns i momentrutan. */
  function direction(s: GameState): Direction | null {
    const now = s.elapsed;
    const mini = s.action.mini;
    if (s.action.key !== playing) {
      playing = s.action.key;
      markerWasInZone = false;
      pressDue = null;
      seen = [];
    }
    // Inget moment (håll in, eller momentet har inte börjat än): bara släppa det som hålls.
    if (mini === null) return finger(null, now, false);

    switch (mini.kind) {
      case 'alternate':
        return finger(mini.next ?? (mini.axis === 'horizontal' ? 'left' : 'up'), now, false);
      case 'sequence':
        return finger(mini.rows[mini.row]?.[mini.index] ?? null, now, false);
      case 'timing': {
        // Reagerar på att markören går in i det gröna fältet, och trycker en reaktionstid senare.
        const inZone = Math.abs(mini.marker - 0.5) <= CONFIG.minigames.timing.zoneWidth / 2;
        if (inZone && !markerWasInZone) pressDue = now + BOT_REACTION_SECONDS;
        markerWasInZone = inZone;
        const due = pressDue !== null && now >= pressDue - EPSILON;
        if (due) pressDue = null;
        // Efter en miss räknas inga tryck en stund: då väntar boten på nästa svep.
        return finger(due && mini.blocked <= 0 ? 'down' : null, now, false);
      }
      case 'balance': {
        // Handlar på temperaturen så som den var för en reaktionstid sedan.
        seen.push({ at: now, level: mini.level });
        while (seen.length > 1 && seen[1].at <= now - BOT_REACTION_SECONDS + EPSILON) seen.shift();
        const old = seen[0].at <= now - BOT_REACTION_SECONDS + EPSILON ? seen[0].level : 0.5;
        const wanted = old < 0.5 - BOT_CALM_BAND / 2 ? 'right' : old > 0.5 + BOT_CALM_BAND / 2 ? 'left' : null;
        return finger(wanted, now, true);
      }
    }
  }

  return {
    input(s: GameState): InputState {
      const wanted = plan(s, options);
      if (!wanted.action) {
        // Går eller står: fingrarna är på gångtangenterna, och momentets minne är glömt.
        held = null;
        releasedAt = -Infinity;
        playing = null;
        return wanted;
      }
      // Knappen hålls in hela momentet, och riktningarna går till momentet.
      const pressed = direction(s);
      return pressed ? { ...MOVES[pressed], action: true } : HOLD;
    },
  };
}

export interface RoundResult {
  phase: Phase;
  frames: number;
  state: GameState;
}

/**
 * Spelar en hel runda med en ny bot.
 * @param eachFrame Anropas efter varje uppdatering, t.ex. för att granska det som ritas.
 *   `input` är det boten tryckte på i bildrutan.
 * @param options Botens val, t.ex. att hämta handduken.
 */
export function playRound(
  seed: number,
  dt: number,
  eachFrame?: (state: GameState, frame: number, input: InputState) => void,
  options: BotOptions = {},
): RoundResult {
  const game = new Game();
  game.start(seed);
  const bot = createBot(options);
  // Klockan ska själv avsluta rundan efter 90 s. Några bilders marginal för flyttalsbrus.
  const maxFrames = Math.ceil(CONFIG.roundSeconds / dt) + 5;
  let frames = 0;
  while (game.state.phase === 'playing' && frames < maxFrames) {
    const input = bot.input(game.state);
    game.update(dt, input);
    frames++;
    eachFrame?.(game.state, frames, input);
  }
  return { phase: game.state.phase, frames, state: game.state };
}
