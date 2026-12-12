import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onPress, type PressEvent, type PressTarget } from '../src/ui/press';

/** Riktiga händelser har också en tidsstämpel. onPress ska inte bry sig om den. */
type FiredEvent = PressEvent & { timeStamp: number };
type Listener = (event: FiredEvent) => void;

/** En knapp som ligger på (100–200, 300–360) och som går att skicka händelser till. */
function fakeButton(): PressTarget & { fire(type: string, event?: Partial<FiredEvent>): void } {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    getBoundingClientRect: () => ({ left: 100, right: 200, top: 300, bottom: 360 }),
    fire: (type, event = {}) => {
      const full: FiredEvent = {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 150,
        clientY: 330,
        timeStamp: 1000,
        ...event,
      };
      for (const listener of listeners.get(type) ?? []) listener(full);
    },
  };
}

function setup(): { button: ReturnType<typeof fakeButton>; presses: () => number } {
  const button = fakeButton();
  let count = 0;
  onPress(button, () => count++);
  return { button, presses: () => count };
}

// onPress glömmer ett fingertryck efter en kort stund. Testerna styr klockan själva.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('onPress', () => {
  it('ett vanligt klick räknas', () => {
    const { button, presses } = setup();
    button.fire('click');
    expect(presses()).toBe(1);
  });

  it('ett finger som trycker och släpper räknas, även utan klick', () => {
    // Så blir det när en tumme ligger kvar på spaken: webbläsaren skickar inget klick
    // för det andra fingret.
    const { button, presses } = setup();
    button.fire('pointerdown', { pointerId: 2 });
    button.fire('pointerup', { pointerId: 2 });
    expect(presses()).toBe(1);
  });

  it('klicket som följer på samma tryck räknas inte en gång till', () => {
    const { button, presses } = setup();
    button.fire('pointerdown', { timeStamp: 1000 });
    button.fire('pointerup', { timeStamp: 1080 });
    button.fire('click', { timeStamp: 1085 });
    expect(presses()).toBe(1);
  });

  it('klicket sväljs oavsett vilka tidsstämplar webbläsaren sätter på händelserna', () => {
    // Klickets tidsstämpel kan vara lika med, tidigare än eller långt ifrån fingrets:
    // webbläsare räknar tiden olika. Det är ändå samma tryck.
    for (const clickStamp of [1080, 1079.9, 900, 0, 1e12]) {
      const { button, presses } = setup();
      button.fire('pointerdown', { timeStamp: 1000 });
      button.fire('pointerup', { timeStamp: 1080 });
      button.fire('click', { timeStamp: clickStamp });
      expect(presses(), `klick med tidsstämpel ${clickStamp}`).toBe(1);
    }
  });

  it('bara ett klick sväljs: nästa klick räknas', () => {
    const { button, presses } = setup();
    button.fire('pointerdown');
    button.fire('pointerup');
    button.fire('click');
    button.fire('click');
    expect(presses()).toBe(2);
  });

  it('ett senare klick räknas som vanligt', () => {
    // Fingertrycket gav inget klick (en tumme låg kvar på spaken). Efter en stund väntar
    // knappen inte längre på det, så ett musklick eller Enter går fram.
    const { button, presses } = setup();
    button.fire('pointerdown');
    button.fire('pointerup');
    vi.advanceTimersByTime(1000);
    button.fire('click');
    expect(presses()).toBe(2);
  });

  it('två fingertryck i följd räknas som två, med eller utan klick emellan', () => {
    const withClicks = setup();
    for (let i = 0; i < 2; i++) {
      withClicks.button.fire('pointerdown');
      withClicks.button.fire('pointerup');
      withClicks.button.fire('click');
    }
    expect(withClicks.presses()).toBe(2);

    const withoutClicks = setup();
    for (let i = 0; i < 2; i++) {
      withoutClicks.button.fire('pointerdown', { pointerId: 2 });
      withoutClicks.button.fire('pointerup', { pointerId: 2 });
    }
    expect(withoutClicks.presses()).toBe(2);
    // Klicket efter det andra trycket hör fortfarande till det.
    withoutClicks.button.fire('click');
    expect(withoutClicks.presses()).toBe(2);
  });

  it('musen sköts av klicket, inte av pointerup', () => {
    const { button, presses } = setup();
    button.fire('pointerdown', { pointerType: 'mouse' });
    button.fire('pointerup', { pointerType: 'mouse' });
    expect(presses()).toBe(0);
    button.fire('click', { pointerType: 'mouse' });
    expect(presses()).toBe(1);
  });

  it('ett finger som släpps utan att ha tryckt ned på knappen räknas inte', () => {
    const { button, presses } = setup();
    button.fire('pointerup');
    expect(presses()).toBe(0);
  });

  it('ett annat finger som släpps räknas inte', () => {
    const { button, presses } = setup();
    button.fire('pointerdown', { pointerId: 2 });
    button.fire('pointerup', { pointerId: 3 });
    expect(presses()).toBe(0);
  });

  it('ett finger som dras av knappen innan det släpps räknas inte', () => {
    const { button, presses } = setup();
    button.fire('pointerdown');
    button.fire('pointerup', { clientX: 150, clientY: 500 });
    expect(presses()).toBe(0);
  });

  it('ett avbrutet tryck (t.ex. när sidan börjar rulla) räknas inte', () => {
    const { button, presses } = setup();
    button.fire('pointerdown');
    button.fire('pointercancel');
    button.fire('pointerup');
    expect(presses()).toBe(0);
  });
});
