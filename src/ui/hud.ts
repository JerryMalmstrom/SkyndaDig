import type { ActionTarget, GameEvent, GameState } from '../sim/game';
import { targetKey, targetLabel } from '../sim/game';
import { guideHint } from '../sim/guide';
import type { MiniState } from '../sim/minigames';
import { wholeSeconds } from '../sim/scoring';
import { nextRequiredTask, TASK_LABELS, TASK_ORDER, type TaskId } from '../sim/tasks';
import './hud.css';
import { describeMini, InstructionTutor, MiniPanel, previewMini } from './minigame';

const BUBBLE_SECONDS = 3;
const LOW_TIME_SECONDS = 15;

export function formatTime(seconds: number): string {
  const whole = wholeSeconds(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}

/** Text och avsändare för pratbubblan, eller null om händelsen inte ska visas. */
export function bubbleFor(event: GameEvent): { speaker: string; text: string } | null {
  switch (event.type) {
    case 'caught':
      return { speaker: event.by === 'parent' ? 'Förälder' : 'Lagkamrat', text: event.line };
    case 'coldWater':
      return { speaker: 'Du', text: 'Brr! Kallt!' };
    case 'slipped':
      return { speaker: 'Du', text: 'Hoppsan! Halt golv!' };
    case 'sockFound':
      return { speaker: 'Du', text: 'Där är strumpan!' };
    case 'searchedEmpty':
      return { speaker: 'Du', text: event.line };
    case 'parentKnock':
      return { speaker: 'Dörren', text: 'Knack, knack!' };
    default:
      return null;
  }
}

/**
 * Momentet som handlingsrutan ska visa för det spelaren kan göra (`prompt`).
 * Medan knappen hålls in (`active`) är det spelets eget moment. Dessförinnan är det en
 * förhandsvisning i utgångsläget, så att spelaren ser vad som väntar. `mini` är null för
 * uppgifterna där man bara håller in.
 */
export function promptMini(
  state: GameState,
  prompt: ActionTarget | null,
): { mini: MiniState | null; active: boolean } {
  if (prompt === null) return { mini: null, active: false };
  if (state.action.key === targetKey(prompt)) return { mini: state.action.mini, active: true };
  return { mini: previewMini(prompt, state), active: false };
}

/** Klocka, checklista, handlingsruta med moment, tips och pratbubblor ovanpå 3D-vyn. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly items = new Map<TaskId, HTMLElement>();
  private readonly sock: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly promptLabel: HTMLElement;
  private readonly panel: MiniPanel;
  private readonly tutor = new InstructionTutor();
  private readonly touch: boolean;
  /** Rundan som visas: en ny runda har ett nytt tillstånd, och då är instruktionerna nya igen. */
  private round: GameState | null = null;
  private lastNow = 0;
  private bubbleUntil = 0;

  constructor(parent: HTMLElement, touch: boolean) {
    this.touch = touch;
    this.root = document.createElement('div');
    // Med touchkontroller måste handlingsrutan flytta på sig i smala fönster (se hud.css).
    this.root.className = touch ? 'hud hud--touch' : 'hud';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="hud-timer">0:00</div>
      <ul class="hud-list"></ul>
      <div class="hud-bubble" hidden></div>
      <div class="hud-hint" hidden></div>
      <div class="hud-prompt" hidden>
        <div class="hud-ring"></div>
        <div class="hud-prompt-body"><span class="hud-prompt-label"></span></div>
      </div>
    `;
    parent.appendChild(this.root);

    this.timer = this.root.querySelector('.hud-timer')!;
    this.bubble = this.root.querySelector('.hud-bubble')!;
    this.hint = this.root.querySelector('.hud-hint')!;
    this.prompt = this.root.querySelector('.hud-prompt')!;
    this.ring = this.root.querySelector('.hud-ring')!;
    this.promptLabel = this.root.querySelector('.hud-prompt-label')!;
    // Momentets pilar eller mätare och instruktionen hamnar under uppgiftens namn.
    this.panel = new MiniPanel(this.root.querySelector<HTMLElement>('.hud-prompt-body')!);

    const list = this.root.querySelector('.hud-list')!;
    for (const task of TASK_ORDER) {
      const item = document.createElement('li');
      item.textContent = task === 'towel' ? `${TASK_LABELS[task]} (frivillig)` : TASK_LABELS[task];
      list.appendChild(item);
      this.items.set(task, item);
    }
    this.sock = document.createElement('li');
    this.sock.className = 'hud-sock';
    list.appendChild(this.sock);
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.bubble.hidden = true;
  }

  /** `prompt` är det spelaren kan göra just nu, `now` är klockan i sekunder. */
  update(state: GameState, prompt: ActionTarget | null, now: number): void {
    if (state !== this.round) {
      this.round = state;
      this.tutor.reset();
    }
    const dt = now - this.lastNow;
    this.lastNow = now;

    this.timer.textContent = formatTime(state.timeLeft);
    this.timer.classList.toggle('is-low', state.timeLeft <= LOW_TIME_SECONDS);

    const next = nextRequiredTask(state.tasks);
    for (const [task, item] of this.items) {
      item.classList.toggle('is-done', state.tasks[task]);
      item.classList.toggle('is-next', task === next);
    }
    this.sock.textContent = `Strumpor: ${state.sock.found ? 2 : 1}/2`;

    for (const event of state.events) {
      const bubble = bubbleFor(event);
      if (!bubble) continue;
      this.bubble.replaceChildren();
      const speaker = document.createElement('small');
      speaker.textContent = bubble.speaker;
      this.bubble.append(speaker, bubble.text);
      this.bubble.hidden = false;
      this.bubbleUntil = now + BUBBLE_SECONDS;
    }
    if (now > this.bubbleUntil) this.bubble.hidden = true;

    const hint = guideHint(state);
    this.hint.hidden = hint === null;
    if (hint) this.hint.textContent = hint;

    const stunned = state.player.stunLeft > 0;
    this.prompt.hidden = prompt === null || stunned;
    if (prompt) {
      this.promptLabel.textContent = targetLabel(prompt);
      const progress =
        state.action.duration > 0 ? (state.action.progress / state.action.duration) * 100 : 0;
      this.ring.style.setProperty('--progress', progress.toFixed(1));

      const { mini, active } = promptMini(state, prompt);
      const view = describeMini(mini, this.touch);
      this.ring.hidden = !view.ring;
      this.prompt.classList.toggle('has-mini', view.kind !== 'hold');
      this.prompt.classList.toggle('is-idle', !active);
      // Bara tiden instruktionen faktiskt syns räknas som att spelaren har sett den.
      const big = view.kind !== 'hold' && !stunned && this.tutor.isBig(view.instruction, dt);
      this.panel.render(view, big);
    }
  }
}
