import { CONFIG } from '../config';
import { dist } from './geometry';
import { BAG, BOOTH_STATIONS, DOOR, HIDING_SPOTS, SPOT, TRUNK } from './layout';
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
import {
  canStartTask,
  createTasks,
  TASK_LABELS,
  taskDuration,
  type TaskId,
  type TaskState,
} from './tasks';
import type { InputState, Vec2 } from './types';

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
  | { type: 'lost' };

/** Det spelaren håller på med just nu (håller in handlingsknappen). */
export interface ActionState {
  key: string | null;
  label: string;
  progress: number;
  duration: number;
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
  /** Det som hände under den senaste uppdateringen. Töms varje bild. */
  events: GameEvent[];
}

const SPOT_TASKS: readonly TaskId[] = ['undress', 'dry', 'dress', 'grabBag'];
const IDLE_ACTION: ActionState = { key: null, label: '', progress: 0, duration: 0 };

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

  constructor() {
    const rng = createRng(1);
    this.state = buildState(1, 'menu', rng, CONFIG.roundSeconds);
    this.parentRng = forkRng(rng);
    this.chattyRng = forkRng(rng);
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
    this.state.events.push({ type: 'started' });
  }

  update(rawDt: number, input: InputState): void {
    const s = this.state;
    s.events = [];
    if (s.phase !== 'playing') return;

    // Skräpvärden (negativt, NaN, oändligt) räknas som ingen tid alls.
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, CONFIG.maxDt) : 0;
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
    movePlayer(p, input, dt);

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

    this.updateAction(dt, input);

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

  private updateAction(dt: number, input: InputState): void {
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
      s.action = {
        key,
        label: targetLabel(target),
        progress: 0,
        duration:
          target.kind === 'task' ? taskDuration(target.task, s.tasks) : CONFIG.sock.searchSeconds,
      };
      if (target.kind === 'task' && target.booth !== null) {
        enterBooth(s.showers, target.booth);
        p.inBooth = target.booth;
      }
    }

    if (target.kind === 'task' && target.task === 'shower') {
      const cold = tickColdWater(s.showers, s.action.progress / s.action.duration, dt);
      if (cold.started) s.events.push({ type: 'coldWater' });
      if (cold.paused) return;
    }

    s.action.progress += dt;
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
