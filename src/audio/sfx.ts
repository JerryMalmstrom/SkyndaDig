import type { GameEvent } from '../sim/game';

type Wave = OscillatorType;

/** En ton: frekvens (Hz), start (s efter nu), längd (s). */
type Note = [frequency: number, start: number, duration: number];

const MELODIES: Record<GameEvent['type'], { wave: Wave; notes: Note[] }> = {
  started: { wave: 'square', notes: [[1800, 0, 0.12], [1800, 0.18, 0.3]] },
  taskDone: { wave: 'triangle', notes: [[660, 0, 0.08], [990, 0.08, 0.14]] },
  slipped: { wave: 'sawtooth', notes: [[500, 0, 0.1], [350, 0.1, 0.1], [200, 0.2, 0.2]] },
  caught: { wave: 'square', notes: [[220, 0, 0.15], [180, 0.18, 0.25]] },
  parentKnock: { wave: 'square', notes: [[120, 0, 0.07], [120, 0.16, 0.07], [120, 0.32, 0.07]] },
  coldWater: { wave: 'sine', notes: [[1400, 0, 0.06], [1700, 0.07, 0.06], [1400, 0.14, 0.06], [1700, 0.21, 0.06]] },
  sockFound: { wave: 'triangle', notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.2]] },
  searchedEmpty: { wave: 'triangle', notes: [[300, 0, 0.12], [250, 0.12, 0.18]] },
  won: { wave: 'triangle', notes: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.4]] },
  lost: { wave: 'sawtooth', notes: [[400, 0, 0.2], [300, 0.2, 0.2], [200, 0.4, 0.5]] },
  // Momenten: korta ljud, eftersom de kan komma flera gånger i sekunden.
  miniStep: { wave: 'triangle', notes: [[520, 0, 0.04]] },
  miniHit: { wave: 'triangle', notes: [[784, 0, 0.05], [1047, 0.05, 0.08]] },
  miniMiss: { wave: 'square', notes: [[160, 0, 0.1]] },
};

const VOLUME = 0.12;

/** Dokumentet, eller något som liknar det, som berättar när sidan syns igen. */
export interface VisibilitySource {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
}

/** Det användaren gör som webbläsare godtar för att släppa fram ljud. */
const UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/** Dokumentet, eller något som liknar det, där spelarens tryck och tangenter hörs. */
export interface GestureSource {
  addEventListener(
    type: (typeof UNLOCK_EVENTS)[number],
    listener: () => void,
    options?: { capture: boolean; passive: boolean },
  ): void;
}

/** Enkla ljudeffekter som skapas i kod med Web Audio. Inga ljudfiler behövs. */
export class Sfx {
  enabled = true;
  private context: AudioContext | null = null;

  /**
   * @param doc Dokumentet som säger till när sidan syns igen. Utelämnas det används
   *   webbläsarens dokument om det finns (i testerna, som körs utan webbläsare, finns inget).
   */
  constructor(
    doc: VisibilitySource | undefined = typeof document === 'undefined' ? undefined : document,
  ) {
    // Webbläsaren pausar ljudet när fliken göms eller telefonen låses.
    // Väck det när sidan syns igen.
    doc?.addEventListener('visibilitychange', () => {
      if (!doc.hidden) void this.resume();
    });
  }

  /**
   * Webbläsare tillåter ljud först efter ett klick. Anropa från en klickhanterare.
   * Löftet löser ut när ljudet har väckts, eller direkt om det inte går.
   * Går att anropa hur ofta som helst: det blir aldrig mer än en ljudmotor, och inget låter.
   */
  unlock(): Promise<void> {
    if (this.context === null) {
      try {
        this.context = new AudioContext();
      } catch {
        this.context = null;
      }
    }
    return this.resume();
  }

  /**
   * Väcker ljudet vid varje tryck och tangent i `source`. Vilken händelse som duger skiljer
   * mellan webbläsare: på iOS kan det krävas att det sker i en hanterare för touchend eller
   * click. Därför lyssnar vi på alla och låter unlock avgöra om något behöver göras.
   */
  unlockOn(source: GestureSource): void {
    for (const type of UNLOCK_EVENTS) {
      // Infångningsfasen, så att ingen annan hanterare kan hinna stoppa händelsen.
      source.addEventListener(type, () => void this.unlock(), { capture: true, passive: true });
    }
  }

  play(events: readonly GameEvent[]): void {
    const context = this.context;
    if (!this.enabled || context === null || events.length === 0) return;
    // Medan ljudet är pausat står dess klocka still. Toner som läggs in då spelas alla på en
    // gång när det väcks. Hoppa över dem och försök väcka ljudet i stället.
    if (context.state !== 'running') {
      void this.resume();
      return;
    }
    for (const event of events) {
      const melody = MELODIES[event.type];
      for (const [frequency, start, duration] of melody.notes) {
        const begin = context.currentTime + start;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = melody.wave;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(VOLUME, begin);
        gain.gain.exponentialRampToValueAtTime(0.001, begin + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(begin);
        oscillator.stop(begin + duration + 0.02);
      }
    }
  }

  private async resume(): Promise<void> {
    const context = this.context;
    if (context === null || context.state === 'running') return;
    try {
      await context.resume();
    } catch {
      // Får ljudet inte startas spelar vi vidare utan ljud.
    }
  }
}
