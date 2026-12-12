import { describe, expect, it } from 'vitest';
import { onPress, type PressEvent, type PressTarget } from '../src/ui/press';

type Listener = (event: PressEvent) => void;

/** En knapp som ligger på (100–200, 300–360) och som går att skicka händelser till. */
function fakeButton(): PressTarget & { fire(type: string, event?: Partial<PressEvent>): void } {
  const listeners = new Map<string, Listener[]>();
  return {
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    getBoundingClientRect: () => ({ left: 100, right: 200, top: 300, bottom: 360 }),
    fire: (type, event = {}) => {
      const full: PressEvent = {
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

  it('ett senare klick räknas som vanligt', () => {
    const { button, presses } = setup();
    button.fire('pointerdown', { timeStamp: 1000 });
    button.fire('pointerup', { timeStamp: 1080 });
    button.fire('click', { timeStamp: 3000 });
    expect(presses()).toBe(2);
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
