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
};

const VOLUME = 0.12;

/** Enkla ljudeffekter som skapas i kod med Web Audio. Inga ljudfiler behövs. */
export class Sfx {
  enabled = true;
  private context: AudioContext | null = null;

  /** Webbläsare tillåter ljud först efter ett klick. Anropa från en klickhanterare. */
  unlock(): void {
    if (this.context === null) {
      try {
        this.context = new AudioContext();
      } catch {
        this.context = null;
      }
    }
    void this.context?.resume();
  }

  play(events: readonly GameEvent[]): void {
    const context = this.context;
    if (!this.enabled || context === null) return;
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
}
