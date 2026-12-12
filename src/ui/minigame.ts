import { CONFIG } from '../config';
import type { Direction } from '../sim/direction';
import { miniFor, type ActionTarget, type GameState } from '../sim/game';
import type { MiniState } from '../sim/minigames';
import './minigame.css';

// Momentrutan: det som visas i handlingsrutan medan (och strax innan) ett moment spelas.
// `describeMini` gör om momentets tillstånd till det som ska synas, och `MiniPanel` ritar det.

/** Så länge visas en instruktion i stor text första gången den syns under en runda. */
export const BIG_INSTRUCTION_SECONDS = 2.5;

/** En del av mätaren, 0–1 från vänster. */
export interface Zone {
  from: number;
  to: number;
}

interface ViewBase {
  /** Vad spelaren ska göra, i klartext. */
  instruction: string;
  /** Sant om förloppsringen ska synas. */
  ring: boolean;
}

/** Det momentrutan ska visa. */
export type MiniView =
  | (ViewBase & { kind: 'hold' })
  /** Kränga och gnugga: två pilar, där den eller de som räknas härnäst är tända. */
  | (ViewBase & { kind: 'alternate'; arrows: readonly { direction: Direction; lit: boolean }[] })
  /** Pricka: mätare med grönt fält och markör, och en prick per träff. */
  | (ViewBase & {
      kind: 'timing';
      marker: number;
      zone: Zone;
      hits: number;
      needed: number;
      /** Sant medan inga tryck räknas efter en miss. */
      blocked: boolean;
    })
  /** Lagom varmt: mätare från kallt till varmt med grönt fält och markör. */
  | (ViewBase & { kind: 'balance'; marker: number; zone: Zone })
  /** Rätt ordning: radens pilar, varav de `filled` första är tryckta, och plaggets namn. */
  | (ViewBase & { kind: 'sequence'; garment: string; arrows: readonly Direction[]; filled: number });

// U+FE0E efter ◀ och ▶ säger "rita som text": annars visar en del telefoner dem som emoji.
// Mellanrummet är hårt (U+00A0), så att ett pilpar aldrig delas på två rader.
const LEFT_RIGHT = '◀\uFE0E\u00A0▶\uFE0E';
const UP_DOWN = '▲\u00A0▼';

/** Plaggen i Klä på dig, ett per rad. */
const GARMENTS: readonly string[] = ['Byxor', 'Tröja', 'Skor'];

function zoneOf(width: number): Zone {
  return { from: 0.5 - width / 2, to: 0.5 + width / 2 };
}

/** Det spelaren ska göra i momentet, efter "Håll in … och". */
function whatToDo(mini: MiniState): string {
  switch (mini.kind) {
    case 'alternate':
      return `tryck ${mini.axis === 'horizontal' ? LEFT_RIGHT : UP_DOWN} omväxlande`;
    case 'timing':
      return 'tryck ▼ i det gröna';
    case 'balance':
      return `håll värmen i det gröna med ${LEFT_RIGHT}`;
    case 'sequence':
      return 'tryck pilarna i ordning';
  }
}

/**
 * Det momentrutan ska visa för ett moment, eller håll in-läget för `null`.
 * @param touch Sant på pekskärm, där knappen heter GÖR i stället för mellanslag.
 */
export function describeMini(mini: MiniState | null, touch: boolean): MiniView {
  if (mini === null) {
    return { kind: 'hold', instruction: touch ? 'Håll in knappen' : 'Håll in MELLANSLAG', ring: true };
  }
  const instruction = `Håll in ${touch ? 'GÖR' : 'MELLANSLAG'} och ${whatToDo(mini)}`;
  switch (mini.kind) {
    case 'alternate': {
      const pair: readonly Direction[] = mini.axis === 'horizontal' ? ['left', 'right'] : ['up', 'down'];
      return {
        kind: 'alternate',
        instruction,
        ring: true,
        arrows: pair.map((direction) => ({ direction, lit: mini.next === null || mini.next === direction })),
      };
    }
    case 'timing':
      return {
        kind: 'timing',
        instruction,
        ring: false,
        marker: mini.marker,
        zone: zoneOf(CONFIG.minigames.timing.zoneWidth),
        hits: mini.hits,
        needed: mini.needed,
        blocked: mini.blocked > 0,
      };
    case 'balance':
      return {
        kind: 'balance',
        instruction,
        ring: true,
        marker: mini.level,
        zone: zoneOf(CONFIG.minigames.balance.zoneWidth),
      };
    case 'sequence': {
      // Ett klart moment står kvar på sista raden, med alla pilar ifyllda.
      const done = mini.row >= mini.rows.length;
      const row = done ? mini.rows.length - 1 : mini.row;
      const arrows = mini.rows[row] ?? [];
      return {
        kind: 'sequence',
        instruction,
        ring: false,
        garment: GARMENTS[row] ?? '',
        arrows,
        filled: done ? arrows.length : mini.index,
      };
    }
  }
}

/**
 * Momentet som hör till `target`, så som det ser ut innan knappen hålls in.
 * Drar aldrig slump: rutan ritas varje bildruta, och samma frö ska ge samma runda.
 */
export function previewMini(target: ActionTarget, state: GameState): MiniState | null {
  if (target.kind === 'task' && target.task === 'shower') {
    // miniFor skulle dra duschens glidning ur båsets generator. Här räcker utgångsläget.
    return {
      kind: 'balance',
      level: 0.5,
      drift: 1,
      driftLeft: 0,
      inZone: 0,
      needed: CONFIG.minigames.balance.seconds,
    };
  }
  return miniFor(target, state);
}

/**
 * Håller reda på vilka instruktioner spelaren har sett under rundan. En instruktion visas
 * stort tills den har synts i sammanlagt BIG_INSTRUCTION_SECONDS; därefter räcker liten text.
 */
export class InstructionTutor {
  private readonly shown = new Map<string, number>();

  /** Ny runda: alla instruktioner är nya igen. */
  reset(): void {
    this.shown.clear();
  }

  /**
   * Anropas varje bildruta som `instruction` syns.
   * @param dt Sekunder sedan förra bildrutan.
   * @returns Sant om instruktionen ska visas stort den här bildrutan.
   */
  isBig(instruction: string, dt: number): boolean {
    const before = this.shown.get(instruction) ?? 0;
    // Skräpvärden räknas som ingen tid, och ett jättesteg (fliken var dold) som ett kort.
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, CONFIG.maxDt) : 0;
    this.shown.set(instruction, before + step);
    return before < BIG_INSTRUCTION_SECONDS;
  }
}

function element(className: string, tag = 'div'): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

/** En pil på en tangent. Pilen är en CSS-triangel, så den ser likadan ut på alla datorer. */
function key(direction: Direction): HTMLElement {
  const cap = element('mini-key');
  cap.append(element(`mini-arrow mini-arrow--${direction}`));
  return cap;
}

/** En liggande mätare med ett grönt fält och en markör. */
function meter(zone: Zone, modifier: string): { root: HTMLElement; marker: HTMLElement } {
  const root = element(`mini-meter ${modifier}`);
  const field = element('mini-zone');
  field.style.left = `${(zone.from * 100).toFixed(1)}%`;
  field.style.width = `${((zone.to - zone.from) * 100).toFixed(1)}%`;
  const marker = element('mini-marker');
  root.append(field, marker);
  return { root, marker };
}

/** Markören är lika bred som mätaren och skjuts i sidled, så att procenten avser mätaren. */
function moveMarker(marker: HTMLElement, at: number): void {
  marker.style.transform = `translateX(${(Math.min(1, Math.max(0, at)) * 100).toFixed(2)}%)`;
}

/** Ritar en MiniView: momentets pilar eller mätare, och instruktionen under. */
export class MiniPanel {
  private readonly widget: HTMLElement;
  private readonly help: HTMLElement;
  /** Det som är uppbyggt just nu. Byggs om bara när momentet (eller raden) byts. */
  private built = '';
  private keys: HTMLElement[] = [];
  private dots: HTMLElement[] = [];
  private marker: HTMLElement | null = null;
  private meterRoot: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.widget = element('mini-widget');
    this.help = element('mini-help', 'small');
    parent.append(this.widget, this.help);
  }

  /** @param big Sant om instruktionen ska visas i stor text. */
  render(view: MiniView, big: boolean): void {
    const signature = this.signature(view);
    if (signature !== this.built) {
      this.build(view);
      this.built = signature;
    }
    if (this.help.textContent !== view.instruction) this.help.textContent = view.instruction;
    this.help.classList.toggle('is-big', big && view.kind !== 'hold');

    switch (view.kind) {
      case 'hold':
        break;
      case 'alternate':
        view.arrows.forEach((arrow, i) => this.keys[i].classList.toggle('is-lit', arrow.lit));
        break;
      case 'sequence':
        this.keys.forEach((cap, i) => {
          cap.classList.toggle('is-done', i < view.filled);
          cap.classList.toggle('is-lit', i === view.filled);
        });
        break;
      case 'timing':
        moveMarker(this.marker!, view.marker);
        this.meterRoot!.classList.toggle('is-blocked', view.blocked);
        this.dots.forEach((dot, i) => dot.classList.toggle('is-on', i < view.hits));
        break;
      case 'balance':
        moveMarker(this.marker!, view.marker);
        break;
    }
  }

  /** Det som avgör vilka element som behövs. Allt annat uppdateras på plats. */
  private signature(view: MiniView): string {
    switch (view.kind) {
      case 'hold':
      case 'balance':
        return view.kind;
      case 'alternate':
        return `alternate:${view.arrows.map((arrow) => arrow.direction).join()}`;
      case 'timing':
        return `timing:${view.needed}`;
      case 'sequence':
        return `sequence:${view.garment}:${view.arrows.join()}`;
    }
  }

  private build(view: MiniView): void {
    this.keys = [];
    this.dots = [];
    this.marker = null;
    this.meterRoot = null;
    this.widget.replaceChildren();
    this.widget.dataset.kind = view.kind;
    this.widget.hidden = view.kind === 'hold';

    switch (view.kind) {
      case 'hold':
        break;
      case 'alternate':
        this.keys = view.arrows.map((arrow) => key(arrow.direction));
        this.widget.append(...this.keys);
        break;
      case 'sequence': {
        const garment = element('mini-garment', 'span');
        garment.textContent = view.garment;
        this.keys = view.arrows.map(key);
        this.widget.append(garment, ...this.keys);
        break;
      }
      case 'timing': {
        const { root, marker } = meter(view.zone, 'mini-meter--timing');
        const dots = element('mini-dots');
        this.dots = Array.from({ length: view.needed }, () => element('mini-dot'));
        dots.append(...this.dots);
        this.widget.append(root, dots);
        this.marker = marker;
        this.meterRoot = root;
        break;
      }
      case 'balance': {
        const { root, marker } = meter(view.zone, 'mini-meter--heat');
        this.widget.append(root);
        this.marker = marker;
        this.meterRoot = root;
        break;
      }
    }
  }
}
