import { CONFIG } from '../config';
import { directionOf, pressedDirection, type Direction } from './direction';
import { dist } from './geometry';
import { BAG, BOOTH_STATIONS, DOOR, HIDING_SPOTS, SPOT, TRUNK } from './layout';
import {
  chill,
  createAlternate,
  createBalance,
  createSequence,
  createTiming,
  miniProgress,
  updateMini,
  type MiniEvent,
  type MiniState,
} from './minigames';
import { initChatty, updateChatty, type ChattyState } from './obstacles/chatty';
import { initParent, parentBlocksDoor, updateParent, type ParentState } from './obstacles/parent';
import { initPuddles, onPuddle, type PuddlesState } from './obstacles/puddles';
import {
  enterBooth,
  initShowers,
  isBoothFree,
  leaveBooth,
  tickColdWater,
  updateShowers,
  type ShowersState,
} from './obstacles/showers';
import { initSock, searchSpot, type SockState } from './obstacles/sock';
import { createPlayer, movePlayer, stunPlayer, tickStun, type PlayerState } from './player';
import { createRng, type Rng } from './rng';
import type { RoundStats } from './scoring';
import { canStartTask, createTasks, TASK_LABELS, type TaskId, type TaskState } from './tasks';
import { NO_INPUT, type InputState, type Vec2 } from './types';

export type Phase = 'menu' | 'playing' | 'won' | 'lost';

export type ActionTarget =
  | { kind: 'task'; task: TaskId; pos: Vec2; booth: number | null }
  | { kind: 'search'; spot: number; pos: Vec2 };

export type GameEvent =
  | { type: 'started' }
  | { type: 'taskDone'; task: TaskId }
  | { type: 'slipped' }
  | { type: 'caught'; by: 'parent' | 'chatty'; line: string }
  | { type: 'parentKnock' }
  | { type: 'coldWater' }
  | { type: 'sockFound' }
  | { type: 'searchedEmpty'; line: string }
  | { type: 'won' }
  | { type: 'lost' }
  // Momenten: ett tryck som räknades, en träff (eller en klar rad) och en miss (eller fel pil).
  | { type: 'miniStep' }
  | { type: 'miniHit' }
  | { type: 'miniMiss' };

/**
 * Det spelaren håller på med just nu (håller in handlingsknappen).
 * För moment är `duration` 1 och `progress` momentets framsteg, så att `progress / duration`
 * betyder samma sak som för uppgifterna där man bara håller in.
 */
export interface ActionState {
  key: string | null;
  label: string;
  progress: number;
  duration: number;
  /** Momentet som pågår, eller null för "håll in". */
  mini: MiniState | null;
}

export interface GameState {
  phase: Phase;
  seed: number;
  timeLeft: number;
  elapsed: number;
  player: PlayerState;
  tasks: TaskState;
  action: ActionState;
  showers: ShowersState;
  sock: SockState;
  parent: ParentState;
  chatty: ChattyState;
  puddles: PuddlesState;
  slips: number;
  parentCaught: number;
  slipImmune: number;
  /**
   * Pilarna i Klä på dig: en rad var för byxor, tröja och skor. Dras en gång per runda ur
   * rundans frö, så att de är desamma om momentet avbryts och börjas om.
   */
  dressRows: readonly (readonly Direction[])[];
  /** Det som hände under den senaste uppdateringen. Töms varje bild. */
  events: GameEvent[];
}

const SPOT_TASKS: readonly TaskId[] = ['undress', 'dry', 'dress', 'grabBag'];
const IDLE_ACTION: ActionState = { key: null, label: '', progress: 0, duration: 0, mini: null };

const MINI_EVENTS: Record<MiniEvent, GameEvent> = {
  step: { type: 'miniStep' },
  hit: { type: 'miniHit' },
  miss: { type: 'miniMiss' },
};

// Bara duschens moment drar slump, och det gör det ur båsets egen generator. De andra
// momenten får den här, som ingen läser.
const UNUSED_RNG = createRng(0);

export function targetKey(target: ActionTarget): string {
  return target.kind === 'task'
    ? `task:${target.task}:${target.booth ?? '-'}`
    : `search:${target.spot}`;
}

export function targetLabel(target: ActionTarget): string {
  return target.kind === 'task'
    ? TASK_LABELS[target.task]
    : `Leta ${HIDING_SPOTS[target.spot].name}`;
}

/** Det närmaste som spelaren kan göra där hen står, eller null. */
export function findAction(s: GameState): ActionTarget | null {
  const can = (task: TaskId): boolean => canStartTask(task, s.tasks, s.sock.found);

  // Den som redan står i ett bås duschar klart där, även om ett närmare bås blir ledigt.
  const own = s.player.inBooth;
  if (own !== null && can('shower')) {
    const pos = BOOTH_STATIONS[own];
    if (dist(s.player.pos, pos) <= CONFIG.player.interactRange) {
      return { kind: 'task', task: 'shower', pos, booth: own };
    }
  }

  const candidates: ActionTarget[] = [];

  const spotTask = SPOT_TASKS.find(can);
  if (spotTask) candidates.push({ kind: 'task', task: spotTask, pos: SPOT, booth: null });
  if (can('packTrunk')) candidates.push({ kind: 'task', task: 'packTrunk', pos: TRUNK, booth: null });
  if (can('towel')) candidates.push({ kind: 'task', task: 'towel', pos: BAG, booth: null });
  if (can('shower')) {
    BOOTH_STATIONS.forEach((pos, i) => {
      if (isBoothFree(s.showers, i) || s.player.inBooth === i) {
        candidates.push({ kind: 'task', task: 'shower', pos, booth: i });
      }
    });
  }
  if (!s.sock.found) {
    HIDING_SPOTS.forEach((spot, i) => {
      if (!s.sock.searched[i]) candidates.push({ kind: 'search', spot: i, pos: spot.pos });
    });
  }

  let best: ActionTarget | null = null;
  let bestDistance: number = CONFIG.player.interactRange;
  for (const candidate of candidates) {
    const d = dist(s.player.pos, candidate.pos);
    if (d <= bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * Momentet som hör till det spelaren kan göra, eller null för "håll in".
 * Duschens glidning dras ur båsets egen slump, och pilarna i Klä på dig är rundans.
 */
export function miniFor(target: ActionTarget, s: GameState): MiniState | null {
  if (target.kind !== 'task') return null;
  const c = CONFIG.minigames;
  switch (target.task) {
    case 'undress':
      return createAlternate('horizontal', c.undressPresses);
    case 'packTrunk':
      return createTiming();
    case 'shower':
      return target.booth === null ? null : createBalance(s.showers.booths[target.booth].rng);
    case 'dry':
      return createAlternate('vertical', s.tasks.towel ? c.dryPressesWithTowel : c.dryPressesWithoutTowel);
    case 'dress':
      return { kind: 'sequence', rows: s.dressRows, row: 0, index: 0 };
    case 'towel':
    case 'grabBag':
    case 'exit':
      return null;
  }
}

/** Sekunderna som knappen ska hållas in för det som inte är ett moment. */
function holdSeconds(target: ActionTarget): number {
  if (target.kind === 'search') return CONFIG.sock.searchSeconds;
  return target.task === 'grabBag' ? CONFIG.tasks.grabBag : CONFIG.tasks.towel;
}

function buildState(seed: number, phase: Phase, rng: Rng, roundSeconds: number): GameState {
  return {
    phase,
    seed,
    timeLeft: roundSeconds,
    elapsed: 0,
    player: createPlayer(),
    tasks: createTasks(),
    action: { ...IDLE_ACTION },
    showers: initShowers(rng),
    sock: initSock(rng, HIDING_SPOTS.length),
    parent: initParent(rng),
    chatty: initChatty(rng),
    puddles: initPuddles(rng),
    slips: 0,
    parentCaught: 0,
    slipImmune: 0,
    dressRows: [],
    events: [],
  };
}

/** En egen slumpgenerator som inte påverkas av hur många tal andra drar. */
function forkRng(rng: Rng): Rng {
  return createRng(rng.int(0, 0x7fffffff));
}

export class Game {
  state: GameState;
  // Föräldern och pratkvarnen har var sin slump för replikerna. Annars skulle replikerna
  // bero på vem som råkar hinna fram först, och det kan skilja mellan bildfrekvenser.
  private parentRng: Rng;
  private chattyRng: Rng;
  /** Förra bildrutans inmatning: ett riktningstryck är skillnaden mellan två bildrutor. */
  private lastInput: InputState = NO_INPUT;
  /**
   * Rörelsen är låst: ett moment pågår, eller har just pågått och spelaren håller fortfarande
   * både knappen och en riktning. Annars skulle sista tryckets riktning flytta figuren i
   * samma stund som momentet blir klart.
   */
  private moveLocked = false;

  constructor() {
    const rng = createRng(1);
    this.state = buildState(1, 'menu', rng, CONFIG.roundSeconds);
    this.parentRng = forkRng(rng);
    this.chattyRng = forkRng(rng);
    this.state.dressRows = createSequence(forkRng(rng)).rows;
  }

  /**
   * Startar en ny runda. Samma frö ger samma hinder. `roundSeconds` är tiden på klockan.
   * Skräpvärden (NaN, oändligt, noll eller negativt) ger den vanliga längden: annars skulle
   * rundan aldrig ta slut, eller vara slut innan den börjat.
   */
  start(seed: number, roundSeconds: number = CONFIG.roundSeconds): void {
    const rng = createRng(seed);
    const valid = Number.isFinite(roundSeconds) && roundSeconds > 0;
    const seconds = valid ? roundSeconds : CONFIG.roundSeconds;
    this.state = buildState(seed, 'playing', rng, seconds);
    this.parentRng = forkRng(rng);
    this.chattyRng = forkRng(rng);
    // Dras sist, så att hindren och replikerna är desamma som före momenten för samma frö.
    this.state.dressRows = createSequence(forkRng(rng)).rows;
    this.lastInput = NO_INPUT;
    this.moveLocked = false;
    this.state.events.push({ type: 'started' });
  }

  update(rawDt: number, input: InputState): void {
    const s = this.state;
    s.events = [];
    if (s.phase !== 'playing') return;

    // Skräpvärden (negativt, NaN, oändligt) räknas som ingen tid alls.
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, CONFIG.maxDt) : 0;
    // En bildruta utan tid har inte hänt: ett tryck i den räknas i nästa riktiga bildruta.
    const pressed = dt > 0 ? pressedDirection(this.lastInput, input) : null;
    if (dt > 0) this.lastInput = { ...input };
    s.elapsed += dt;
    s.timeLeft = Math.max(0, s.timeLeft - dt);
    if (s.timeLeft <= 0) {
      this.cancelAction();
      s.phase = 'lost';
      s.events.push({ type: 'lost' });
      return;
    }

    const p = s.player;
    tickStun(p, dt);
    s.slipImmune = Math.max(0, s.slipImmune - dt);
    // Medan ett moment pågår och knappen hålls in går riktningarna till momentet, och
    // spelaren står still. Annars skulle hen glida ur räckhåll medan hen spelar. Låset
    // ligger kvar efter momentet tills riktningen eller knappen har släppts.
    if (!input.action) this.moveLocked = false;
    else if (s.action.mini !== null) this.moveLocked = true;
    else if (directionOf(input) === null) this.moveLocked = false;
    movePlayer(p, this.moveLocked ? { ...input, moveX: 0, moveZ: 0 } : input, dt);

    if (p.running && s.slipImmune <= 0 && onPuddle(s.puddles, p.pos)) {
      stunPlayer(p, 'slip', CONFIG.puddles.slipSeconds);
      s.slipImmune = CONFIG.puddles.slipSeconds + CONFIG.puddles.immuneAfter;
      s.slips++;
      s.events.push({ type: 'slipped' });
    }

    updateShowers(s.showers, dt);

    const parentEvent = updateParent(s.parent, dt, s.elapsed, p.pos, this.parentRng);
    if (parentEvent?.type === 'knock') s.events.push({ type: 'parentKnock' });
    if (parentEvent?.type === 'caught') {
      stunPlayer(p, 'talk', CONFIG.parent.stun);
      s.parentCaught++;
      s.events.push({ type: 'caught', by: 'parent', line: parentEvent.line });
    }

    const chattyEvent = updateChatty(
      s.chatty,
      dt,
      s.elapsed,
      p.pos,
      p.inBooth !== null,
      this.chattyRng,
    );
    if (chattyEvent) {
      stunPlayer(p, 'talk', CONFIG.chatty.stun);
      s.events.push({ type: 'caught', by: 'chatty', line: chattyEvent.line });
    }

    this.updateAction(dt, input, pressed);

    if (
      s.tasks.grabBag &&
      !parentBlocksDoor(s.parent) &&
      dist(p.pos, DOOR) <= CONFIG.player.exitRange
    ) {
      s.tasks.exit = true;
      s.phase = 'won';
      s.events.push({ type: 'taskDone', task: 'exit' }, { type: 'won' });
    }
  }

  stats(): RoundStats {
    const s = this.state;
    return {
      won: s.phase === 'won',
      timeLeft: s.timeLeft,
      usedTowel: s.tasks.towel,
      slips: s.slips,
      parentCaught: s.parentCaught,
    };
  }

  /** @param pressed Riktningen som trycktes den här bildrutan, eller null. */
  private updateAction(dt: number, input: InputState, pressed: Direction | null): void {
    const s = this.state;
    const p = s.player;
    const target = input.action && p.stunLeft <= 0 ? findAction(s) : null;
    if (!target) {
      this.cancelAction();
      return;
    }

    const key = targetKey(target);
    if (s.action.key !== key) {
      this.cancelAction();
      const mini = miniFor(target, s);
      s.action = {
        key,
        label: targetLabel(target),
        progress: 0,
        duration: mini ? 1 : holdSeconds(target),
        mini,
      };
      if (target.kind === 'task' && target.booth !== null) {
        enterBooth(s.showers, target.booth);
        p.inBooth = target.booth;
      }
    }

    const mini = s.action.mini;
    if (mini === null) {
      // Håll in: tiden går så länge knappen är nere.
      s.action.progress += dt;
    } else {
      const booth = target.kind === 'task' ? target.booth : null;
      const rng = booth === null ? UNUSED_RNG : s.showers.booths[booth].rng;
      for (const event of updateMini(mini, dt, pressed, directionOf(input), rng)) {
        s.events.push(MINI_EVENTS[event]);
      }
      // Kallt vatten pausar inte duschen: temperaturen hoppar till den kalla änden, och
      // spelaren får styra tillbaka den.
      if (mini.kind === 'balance' && tickColdWater(s.showers, miniProgress(mini))) {
        chill(mini);
        s.events.push({ type: 'coldWater' });
      }
      s.action.progress = miniProgress(mini);
    }
    if (s.action.progress >= s.action.duration) this.completeAction(target);
  }

  private completeAction(target: ActionTarget): void {
    const s = this.state;
    if (target.kind === 'task') {
      s.tasks[target.task] = true;
      s.events.push({ type: 'taskDone', task: target.task });
    } else {
      const result = searchSpot(s.sock, target.spot);
      if (result === 'found') s.events.push({ type: 'sockFound' });
      if (result === 'empty') {
        s.events.push({ type: 'searchedEmpty', line: HIDING_SPOTS[target.spot].emptyLine });
      }
    }
    this.cancelAction();
  }

  /** Avbryter det spelaren håller på med och lämnar duschbåset om hen står i ett. */
  private cancelAction(): void {
    const s = this.state;
    if (s.player.inBooth !== null) {
      leaveBooth(s.showers, s.player.inBooth);
      s.player.inBooth = null;
    }
    s.action = { ...IDLE_ACTION };
  }
}
