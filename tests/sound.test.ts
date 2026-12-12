import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PressEvent } from '../src/ui/press';
import { SoundSwitch, type SoundButton } from '../src/ui/sound';

type Listener = (event: PressEvent) => void;

interface FakeButton extends SoundButton {
  /** Ett klick utan pekare, som från tangentbordet. */
  click(): void;
  /** Ett helt musklick, så som webbläsaren skickar det. */
  mouseClick(): void;
  /** Ett finger trycker och släpper. Oftast skickar webbläsaren ett klick efteråt, inte alltid. */
  tap(pointerId: number, options?: { click: boolean }): void;
}

/** En knapp som ligger på (0–100, 0–40) och som går att trycka på som i webbläsaren. */
function fakeButton(): FakeButton {
  const listeners = new Map<string, Listener[]>();
  const fire = (type: string, pointerType: string, pointerId: number): void => {
    const event: PressEvent = { pointerId, pointerType, clientX: 50, clientY: 20 };
    for (const listener of listeners.get(type) ?? []) listener(event);
  };
  return {
    textContent: '',
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    getBoundingClientRect: () => ({ left: 0, right: 100, top: 0, bottom: 40 }),
    click: () => fire('click', '', 0),
    mouseClick: () => {
      fire('pointerdown', 'mouse', 1);
      fire('pointerup', 'mouse', 1);
      fire('click', 'mouse', 1);
    },
    tap: (pointerId, options = { click: true }) => {
      fire('pointerdown', 'touch', pointerId);
      fire('pointerup', 'touch', pointerId);
      if (options.click) fire('click', 'touch', pointerId);
    },
  };
}

// Knapparna glömmer ett fingertryck efter en kort stund (se onPress). Testerna styr klockan.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SoundSwitch', () => {
  it('börjar med ljudet på och skriver det på knappen', () => {
    const button = fakeButton();
    new SoundSwitch(() => {}).attach(button);
    expect(button.textContent).toBe('Ljud: på');
  });

  it('ett klick stänger av, nästa slår på igen', () => {
    const changes: boolean[] = [];
    const button = fakeButton();
    const sound = new SoundSwitch((enabled) => changes.push(enabled));
    sound.attach(button);

    button.click();
    expect(button.textContent).toBe('Ljud: av');
    expect(sound.enabled).toBe(false);

    button.click();
    expect(button.textContent).toBe('Ljud: på');
    expect(sound.enabled).toBe(true);
    expect(changes).toEqual([false, true]);
  });

  it('menyns och resultatskärmens knappar delar läge och visar samma text', () => {
    const changes: boolean[] = [];
    const inMenu = fakeButton();
    const inResult = fakeButton();
    const sound = new SoundSwitch((enabled) => changes.push(enabled));
    sound.attach(inMenu);
    sound.attach(inResult);

    inResult.click();
    expect(inMenu.textContent).toBe('Ljud: av');
    expect(inResult.textContent).toBe('Ljud: av');

    inMenu.click();
    expect(inMenu.textContent).toBe('Ljud: på');
    expect(inResult.textContent).toBe('Ljud: på');
    expect(changes).toEqual([false, true]);
  });

  it('en knapp som kopplas in sent får rätt text direkt', () => {
    const first = fakeButton();
    const late = fakeButton();
    const sound = new SoundSwitch(() => {});
    sound.attach(first);
    first.click();
    sound.attach(late);
    expect(late.textContent).toBe('Ljud: av');
  });

  /** En ljudväljare med en knapp, och en lista över varje gång ljudet har växlats. */
  function single(): { button: FakeButton; sound: SoundSwitch; changes: boolean[] } {
    const changes: boolean[] = [];
    const button = fakeButton();
    const sound = new SoundSwitch((enabled) => changes.push(enabled));
    sound.attach(button);
    return { button, sound, changes };
  }

  it('ett fingertryck växlar ljudet exakt en gång, fast ett klick följer på det', () => {
    const { button, sound, changes } = single();
    button.tap(1);
    expect(changes).toEqual([false]);
    expect(sound.enabled).toBe(false);
    expect(button.textContent).toBe('Ljud: av');
    // Inget mer händer i efterhand.
    vi.advanceTimersByTime(2000);
    expect(changes).toEqual([false]);
  });

  it('ett andra finger växlar ljudet exakt en gång, fast inget klick följer på det', () => {
    // Så blir det när en tumme ligger kvar på spaken.
    const { button, sound, changes } = single();
    button.tap(2, { click: false });
    expect(changes).toEqual([false]);
    expect(sound.enabled).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(changes).toEqual([false]);
  });

  it('ett musklick växlar ljudet exakt en gång', () => {
    const { button, sound, changes } = single();
    button.mouseClick();
    expect(changes).toEqual([false]);
    expect(sound.enabled).toBe(false);
  });

  it('två tryck i följd växlar två gånger', () => {
    for (const press of [
      (button: FakeButton) => button.tap(1),
      (button: FakeButton) => button.tap(2, { click: false }),
      (button: FakeButton) => button.mouseClick(),
    ]) {
      const { button, sound, changes } = single();
      press(button);
      press(button);
      expect(changes).toEqual([false, true]);
      expect(sound.enabled).toBe(true);
      expect(button.textContent).toBe('Ljud: på');
    }
  });

  it('ett fingertryck på den ena knappen sväljer inte ett klick på den andra', () => {
    const changes: boolean[] = [];
    const inMenu = fakeButton();
    const inResult = fakeButton();
    const sound = new SoundSwitch((enabled) => changes.push(enabled));
    sound.attach(inMenu);
    sound.attach(inResult);
    inMenu.tap(2, { click: false });
    inResult.mouseClick();
    expect(changes).toEqual([false, true]);
  });
});
