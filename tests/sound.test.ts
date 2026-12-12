import { describe, expect, it } from 'vitest';
import { SoundSwitch } from '../src/ui/sound';

interface FakeButton {
  textContent: string | null;
  click(): void;
  addEventListener(type: 'click', listener: () => void): void;
}

function fakeButton(): FakeButton {
  const listeners: Array<() => void> = [];
  return {
    textContent: '',
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
    click: () => listeners.forEach((listener) => listener()),
  };
}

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
});
