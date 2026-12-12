import type { ActionTarget, GameEvent, GameState } from '../sim/game';
import { targetLabel } from '../sim/game';
import { guideHint } from '../sim/guide';
import { wholeSeconds } from '../sim/scoring';
import { nextRequiredTask, TASK_LABELS, TASK_ORDER, type TaskId } from '../sim/tasks';
import './hud.css';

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

/** Klocka, checklista, förloppsring, tips och pratbubblor ovanpå 3D-vyn. */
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
  private bubbleUntil = 0;

  constructor(parent: HTMLElement, touch: boolean) {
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
        <div><span class="hud-prompt-label"></span>
        <small>${touch ? 'Håll in knappen' : 'Håll in MELLANSLAG'}</small></div>
      </div>
    `;
    parent.appendChild(this.root);

    this.timer = this.root.querySelector('.hud-timer')!;
    this.bubble = this.root.querySelector('.hud-bubble')!;
    this.hint = this.root.querySelector('.hud-hint')!;
    this.prompt = this.root.querySelector('.hud-prompt')!;
    this.ring = this.root.querySelector('.hud-ring')!;
    this.promptLabel = this.root.querySelector('.hud-prompt-label')!;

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
    }
  }
}
