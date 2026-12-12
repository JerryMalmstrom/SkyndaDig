import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sfx } from '../src/audio/sfx';
import type { GameEvent } from '../src/sim/game';

/** Det lilla av AudioContext som Sfx använder. */
class FakeContext {
  static last: FakeContext | null = null;
  static created = 0;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  currentTime = 5;
  destination = {};
  oscillators = 0;
  resumes = 0;

  constructor() {
    FakeContext.last = this;
    FakeContext.created++;
  }

  resume(): Promise<void> {
    this.resumes++;
    return Promise.resolve();
  }

  createOscillator(): unknown {
    this.oscillators++;
    const node = { connect: () => node };
    return {
      type: 'sine',
      frequency: { value: 0 },
      connect: () => node,
      start: () => {},
      stop: () => {},
    };
  }

  createGain(): unknown {
    const node = { connect: () => node };
    return {
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: () => node,
    };
  }
}

interface FakeDocument {
  hidden: boolean;
  fire(): void;
  addEventListener(type: string, listener: () => void): void;
}

function fakeDocument(): FakeDocument {
  const listeners: Array<() => void> = [];
  return {
    hidden: false,
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
    fire: () => listeners.forEach((listener) => listener()),
  };
}

const WON: GameEvent[] = [{ type: 'won' }];

function unlocked(doc = fakeDocument()): { sfx: Sfx; context: FakeContext } {
  vi.stubGlobal('AudioContext', FakeContext);
  const sfx = new Sfx(doc);
  void sfx.unlock();
  return { sfx, context: FakeContext.last! };
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeContext.last = null;
  FakeContext.created = 0;
});

describe('Sfx', () => {
  it('spelar när ljudet är igång', () => {
    const { sfx, context } = unlocked();
    context.state = 'running';
    sfx.play(WON);
    expect(context.oscillators).toBe(4);
  });

  it('köar ingenting medan ljudet är pausat, utan försöker väcka det', () => {
    const { sfx, context } = unlocked();
    const resumesBefore = context.resumes;
    sfx.play(WON);
    sfx.play(WON);
    expect(context.oscillators).toBe(0);
    expect(context.resumes).toBe(resumesBefore + 2);

    // När ljudet väl kommer igång spelas bara det som händer då, inte det gamla.
    context.state = 'running';
    sfx.play([{ type: 'taskDone', task: 'undress' }]);
    expect(context.oscillators).toBe(2);
  });

  it('är tyst när ljudet är avstängt', () => {
    const { sfx, context } = unlocked();
    context.state = 'running';
    sfx.enabled = false;
    sfx.play(WON);
    expect(context.oscillators).toBe(0);
  });

  it('gör ingenting före första klicket', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const sfx = new Sfx(fakeDocument());
    sfx.play(WON);
    expect(FakeContext.last).toBeNull();
  });

  it('unlock löser ut när ljudet har väckts, även om det inte går', async () => {
    const { sfx, context } = unlocked();
    context.resume = () => Promise.reject(new Error('nekad'));
    await expect(sfx.unlock()).resolves.toBeUndefined();
  });

  it('unlock tål att anropas hur många gånger som helst', async () => {
    // Varje tryck och tangent i spelet anropar unlock. Det får aldrig bli fler ljudmotorer
    // av det, och inga toner (startvisslan spelas bara av den som startar rundan).
    const { sfx, context } = unlocked();
    for (let i = 0; i < 50; i++) await sfx.unlock();
    expect(FakeContext.created).toBe(1);
    expect(FakeContext.last).toBe(context);
    expect(context.oscillators).toBe(0);

    // När ljudet väl är igång gör unlock ingenting alls.
    context.state = 'running';
    const resumesBefore = context.resumes;
    for (let i = 0; i < 50; i++) await sfx.unlock();
    expect(context.resumes).toBe(resumesBefore);
    expect(FakeContext.created).toBe(1);
    expect(context.oscillators).toBe(0);

    // Och ljudet fungerar som vanligt efteråt.
    sfx.play(WON);
    expect(context.oscillators).toBe(4);
  });

  it.each(['pointerup', 'touchend', 'click', 'keydown'])('unlockOn väcker ljudet vid %s', (type) => {
    vi.stubGlobal('AudioContext', FakeContext);
    const listeners = new Map<string, () => void>();
    const sfx = new Sfx(fakeDocument());
    sfx.unlockOn({ addEventListener: (name, listener) => listeners.set(name, listener) });
    expect(FakeContext.created).toBe(0);

    listeners.get(type)!();
    expect(FakeContext.created).toBe(1);
    expect(FakeContext.last!.resumes).toBe(1);
    // Inget låter av att ljudet väcks.
    expect(FakeContext.last!.oscillators).toBe(0);

    // Fler händelser ger ingen ny ljudmotor.
    for (const listener of listeners.values()) listener();
    expect(FakeContext.created).toBe(1);
  });

  it('klarar sig utan AudioContext', async () => {
    const sfx = new Sfx(fakeDocument());
    await expect(sfx.unlock()).resolves.toBeUndefined();
    expect(() => sfx.play(WON)).not.toThrow();
  });

  it('väcker ljudet när sidan blir synlig igen', () => {
    const doc = fakeDocument();
    const { context } = unlocked(doc);
    const resumesBefore = context.resumes;

    doc.hidden = true;
    doc.fire();
    expect(context.resumes).toBe(resumesBefore);

    doc.hidden = false;
    doc.fire();
    expect(context.resumes).toBe(resumesBefore + 1);
  });

  it('väcker inte ett ljud som redan är igång', () => {
    const doc = fakeDocument();
    const { context } = unlocked(doc);
    context.state = 'running';
    const resumesBefore = context.resumes;
    doc.fire();
    expect(context.resumes).toBe(resumesBefore);
  });
});
