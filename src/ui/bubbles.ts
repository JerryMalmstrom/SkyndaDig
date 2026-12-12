// Pratbubblor: repliker som visas ovanför den som säger dem och följer figuren på skärmen.
// Det som går att räkna utan webbläsare (vem som säger vad, hur länge, och var bubblan
// hamnar) är rena funktioner och en klass utan DOM. `Bubbles` längst ned ritar.

import type { GameEvent, GameState } from '../sim/game';
import { BOOTH_STATIONS, PARENT_POS } from '../sim/layout';
import './bubbles.css';

export type Speaker = 'player' | 'parent' | 'chatty';
export const SPEAKERS: readonly Speaker[] = ['player', 'parent', 'chatty'];

/** Så länge visas en replik (sekunder). */
export const BUBBLE_SECONDS = 3;
/** Så nära fönstrets kant får en bubbla ligga (bildpunkter). */
export const BUBBLE_MARGIN = 8;
/** Spetsens höjd under bubblan (bildpunkter). Samma tal står i bubbles.css. */
export const TAIL_HEIGHT = 10;
/** Så långt in från bubblans hörn måste spetsen sitta, så att den hamnar på den raka kanten. */
export const TAIL_INSET = 18;

/** Bubblans fästpunkt över golvet (meter): strax ovanför huvudet på ett barn och på föräldern. */
export const CHILD_HEIGHT = 1.9;
export const ADULT_HEIGHT = 2.3;

export interface Line {
  speaker: Speaker;
  text: string;
}

/** Repliken som en händelse ger, eller null om ingen säger något. */
export function lineFor(event: GameEvent, _state: GameState): Line | null {
  switch (event.type) {
    case 'caught':
      return { speaker: event.by, text: event.line };
    case 'coldWater':
      return { speaker: 'player', text: 'Brr, kallt!' };
    case 'slipped':
      return { speaker: 'player', text: 'Aj!' };
    case 'searchedEmpty':
      return { speaker: 'player', text: event.line };
    case 'sockFound':
      return { speaker: 'player', text: 'Där är den!' };
    case 'miniMiss':
      return { speaker: 'player', text: 'Hoppsan!' };
    default:
      return null;
  }
}

/** Punkten i rummet som talarens bubbla fästs vid. */
export function speakerAnchor(state: GameState, speaker: Speaker): { x: number; y: number; z: number } {
  switch (speaker) {
    case 'player': {
      // I duschen ritas spelaren inte. Då fästs bubblan vid båset.
      const booth = state.player.inBooth;
      const pos = booth === null ? state.player.pos : BOOTH_STATIONS[booth];
      return { x: pos.x, y: CHILD_HEIGHT, z: pos.z };
    }
    case 'chatty':
      return { x: state.chatty.pos.x, y: CHILD_HEIGHT, z: state.chatty.pos.z };
    case 'parent':
      return { x: PARENT_POS.x, y: ADULT_HEIGHT, z: PARENT_POS.z };
  }
}

/** Om talaren finns att fästa en bubbla vid. Föräldern syns bara medan hen står i dörren. */
export function speakerShown(state: GameState, speaker: Speaker): boolean {
  if (speaker !== 'parent') return true;
  return state.parent.phase === 'watching' || state.parent.phase === 'talking';
}

export interface Placement {
  /** Bubblans övre vänstra hörn i fönstret. */
  left: number;
  top: number;
  /** Spetsens läge i sidled, räknat från bubblans vänsterkant. */
  tailX: number;
}

/**
 * Var en bubbla ska ligga: ovanför `point` (talarens punkt på skärmen) och centrerad, men
 * alltid helt innanför fönstret. Spetsen sitter så nära punkten som bubblans underkant räcker.
 */
export function placeBubble(
  point: { x: number; y: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): Placement {
  const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, value));
  const left = clamp(
    point.x - size.width / 2,
    BUBBLE_MARGIN,
    viewport.width - BUBBLE_MARGIN - size.width,
  );
  const top = clamp(
    point.y - TAIL_HEIGHT - size.height,
    BUBBLE_MARGIN,
    viewport.height - BUBBLE_MARGIN - size.height,
  );
  const tailX = clamp(point.x - left, TAIL_INSET, size.width - TAIL_INSET);
  return { left, top, tailX };
}

/**
 * Håller reda på vem som säger vad just nu: högst en replik per talare, i `BUBBLE_SECONDS`.
 * Läser rundans händelser en gång per bildruta.
 */
export class Speech {
  private readonly lines = new Map<Speaker, { text: string; until: number }>();
  private round: GameState | null = null;
  /** Handlingen som pågick förra bildrutan, och om "Hoppsan!" redan har sagts under den. */
  private actionKey: string | null = null;
  private oopsSaid = false;

  /** `now` är klockan i sekunder. */
  update(state: GameState, now: number): void {
    if (state !== this.round) {
      this.clear();
      this.round = state;
    }
    // Efter rundans slut står simuleringen still och den sista bildrutans händelser ligger kvar.
    if (state.phase !== 'playing') {
      this.lines.clear();
      return;
    }
    if (state.action.key !== this.actionKey) {
      this.actionKey = state.action.key;
      this.oopsSaid = false;
    }
    for (const event of state.events) {
      const line = lineFor(event, state);
      if (!line) continue;
      if (event.type === 'miniMiss') {
        // Den som missar flera gånger i samma moment ska inte få en bubbla för varje.
        if (this.oopsSaid) continue;
        this.oopsSaid = true;
      }
      this.lines.set(line.speaker, { text: line.text, until: now + BUBBLE_SECONDS });
    }
    for (const [speaker, line] of this.lines) {
      if (now >= line.until) this.lines.delete(speaker);
    }
  }

  /** Det talaren säger vid tiden `now`, eller null. */
  line(speaker: Speaker, now: number): string | null {
    const line = this.lines.get(speaker);
    return line && now < line.until ? line.text : null;
  }

  clear(): void {
    this.lines.clear();
    this.actionKey = null;
    this.oopsSaid = false;
  }
}

/** En världspunkt på skärmen, så som `SceneContext.toScreen` ger den. */
export type ToScreen = (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };

/**
 * Ritar pratbubblorna. De ligger i ett eget lager under klockan, handlingsrutan och
 * touchkontrollerna, så att en bubbla aldrig skymmer det spelaren behöver för att spela,
 * men över checklistan (se hud.css), så att repliken går att läsa.
 */
export class Bubbles {
  private readonly layer: HTMLElement;
  private readonly speech = new Speech();
  private readonly elements = new Map<Speaker, { box: HTMLElement; text: HTMLElement }>();

  constructor(parent: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.className = 'bubbles';
    for (const speaker of SPEAKERS) {
      const box = document.createElement('div');
      box.className = `bubble bubble--${speaker}`;
      box.hidden = true;
      const text = document.createElement('span');
      text.className = 'bubble-text';
      box.append(text);
      this.layer.append(box);
      this.elements.set(speaker, { box, text });
    }
    // Först i gränssnittet: det som läggs till senare ritas ovanpå.
    parent.prepend(this.layer);
  }

  /** Läser rundans händelser och flyttar bubblorna till talarna. Anropas varje bildruta. */
  update(state: GameState, now: number, toScreen: ToScreen): void {
    this.speech.update(state, now);
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    for (const speaker of SPEAKERS) {
      const { box, text } = this.elements.get(speaker)!;
      const line = this.speech.line(speaker, now);
      const anchor = speakerAnchor(state, speaker);
      const point = toScreen(anchor.x, anchor.y, anchor.z);
      if (line === null || !speakerShown(state, speaker) || !point.visible) {
        box.hidden = true;
        continue;
      }
      if (text.textContent !== line) text.textContent = line;
      box.hidden = false;
      const placed = placeBubble(point, { width: box.offsetWidth, height: box.offsetHeight }, viewport);
      box.style.transform = `translate(${Math.round(placed.left)}px, ${Math.round(placed.top)}px)`;
      box.style.setProperty('--tail-x', `${Math.round(placed.tailX)}px`);
    }
  }

  /** Tar bort alla bubblor, t.ex. när rundan slutar. */
  clear(): void {
    this.speech.clear();
    for (const { box } of this.elements.values()) box.hidden = true;
  }
}
