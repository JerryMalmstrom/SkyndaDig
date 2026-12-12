import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { combineInputs } from '../src/input/input';
import { Keyboard, keysToInput } from '../src/input/keyboard';

const keys = (...codes: string[]): Set<string> => new Set(codes);

describe('keysToInput', () => {
  it('ger ingen rörelse utan tangenter', () => {
    expect(keysToInput(keys())).toEqual({ moveX: 0, moveZ: 0, action: false });
  });

  it('WASD och piltangenter styr åt samma håll', () => {
    expect(keysToInput(keys('KeyD'))).toMatchObject({ moveX: 1, moveZ: 0 });
    expect(keysToInput(keys('ArrowRight'))).toMatchObject({ moveX: 1, moveZ: 0 });
    expect(keysToInput(keys('KeyA'))).toMatchObject({ moveX: -1, moveZ: 0 });
    expect(keysToInput(keys('KeyW'))).toMatchObject({ moveX: 0, moveZ: -1 });
    expect(keysToInput(keys('ArrowDown'))).toMatchObject({ moveX: 0, moveZ: 1 });
  });

  it('diagonal rörelse har styrka 1', () => {
    const input = keysToInput(keys('KeyD', 'KeyS'));
    expect(Math.hypot(input.moveX, input.moveZ)).toBeCloseTo(1);
  });

  it('motsatta tangenter tar ut varandra', () => {
    expect(keysToInput(keys('KeyA', 'KeyD'))).toMatchObject({ moveX: 0, moveZ: 0 });
  });

  it('Shift ger försiktig gång', () => {
    const input = keysToInput(keys('KeyD', 'ShiftLeft'));
    const strength = Math.hypot(input.moveX, input.moveZ);
    expect(strength).toBeGreaterThan(0);
    expect(strength).toBeLessThan(CONFIG.player.walkThreshold);
  });

  it('mellanslag och E är handlingsknapp', () => {
    expect(keysToInput(keys('Space')).action).toBe(true);
    expect(keysToInput(keys('KeyE')).action).toBe(true);
    expect(keysToInput(keys('KeyD')).action).toBe(false);
  });
});

describe('combineInputs', () => {
  it('den starkaste rörelsen vinner och handlingsknappen räcker från en källa', () => {
    const keyboard = { moveX: 0, moveZ: 0, action: true };
    const touch = { moveX: 0.3, moveZ: -0.4, action: false };
    expect(combineInputs(keyboard, touch)).toEqual({ moveX: 0.3, moveZ: -0.4, action: true });
    expect(combineInputs(touch, keyboard)).toEqual({ moveX: 0.3, moveZ: -0.4, action: true });
  });
});

/** Falskt händelsemål: sparar lyssnarna så att testet kan skicka händelser till dem. */
class FakeTarget {
  hidden = false;
  private readonly listeners = new Map<string, Array<(event: never) => void>>();

  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  emit(type: string, event: object = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event as never);
  }
}

interface FakeKeyEvent {
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  target: object | null;
  prevented: boolean;
  preventDefault(): void;
}

const BODY = { tagName: 'BODY' };
const BUTTON = { tagName: 'BUTTON' };

function keyEvent(code: string, extra: Partial<FakeKeyEvent> = {}): FakeKeyEvent {
  return {
    code,
    repeat: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    target: BODY,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
    ...extra,
  };
}

describe('Keyboard', () => {
  const setup = () => {
    const target = new FakeTarget();
    const doc = new FakeTarget();
    return { target, doc, keyboard: new Keyboard(target, doc) };
  };

  it('fungerar utan dokument och läser nedtryckta tangenter', () => {
    const target = new FakeTarget();
    const keyboard = new Keyboard(target);
    target.emit('keydown', keyEvent('KeyD'));
    expect(keyboard.read()).toMatchObject({ moveX: 1, moveZ: 0 });
    target.emit('keyup', keyEvent('KeyD'));
    expect(keyboard.read()).toMatchObject({ moveX: 0, moveZ: 0 });
  });

  it('stoppar webbläsarens standardbeteende för mellanslag och pilar på sidan', () => {
    const { target, keyboard } = setup();
    const space = keyEvent('Space');
    const arrow = keyEvent('ArrowDown');
    target.emit('keydown', space);
    target.emit('keydown', arrow);
    expect(space.prevented).toBe(true);
    expect(arrow.prevented).toBe(true);
    expect(keyboard.read()).toMatchObject({ moveZ: 1, action: true });
  });

  it('rör inte standardbeteendet för vanliga tangenter', () => {
    const { target } = setup();
    const event = keyEvent('KeyD');
    target.emit('keydown', event);
    expect(event.prevented).toBe(false);
  });

  it('låter mellanslag och pilar fungera på knappar, länkar och textfält', () => {
    const { target } = setup();
    const targets = [
      BUTTON,
      { tagName: 'A' },
      { tagName: 'INPUT' },
      { tagName: 'SELECT' },
      { tagName: 'TEXTAREA' },
      { tagName: 'DIV', isContentEditable: true },
    ];
    for (const element of targets) {
      const space = keyEvent('Space', { target: element });
      const arrow = keyEvent('ArrowUp', { target: element });
      target.emit('keydown', space);
      target.emit('keydown', arrow);
      expect(space.prevented).toBe(false);
      expect(arrow.prevented).toBe(false);
    }
  });

  it('stoppar autorepeterat mellanslag även på en knapp', () => {
    const { target } = setup();
    const held = keyEvent('Space', { target: BUTTON, repeat: true });
    target.emit('keydown', held);
    expect(held.prevented).toBe(true);
  });

  it('stoppar inte autorepeterade pilar på en knapp', () => {
    const { target } = setup();
    const held = keyEvent('ArrowDown', { target: BUTTON, repeat: true });
    target.emit('keydown', held);
    expect(held.prevented).toBe(false);
  });

  it('låter kortkommandon med Ctrl, Alt och Meta vara och registrerar dem inte', () => {
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey'] as const) {
      const { target, keyboard } = setup();
      const save = keyEvent('KeyS', { [modifier]: true });
      const arrow = keyEvent('ArrowLeft', { [modifier]: true });
      const space = keyEvent('Space', { [modifier]: true });
      target.emit('keydown', save);
      target.emit('keydown', arrow);
      target.emit('keydown', space);
      expect(save.prevented).toBe(false);
      expect(arrow.prevented).toBe(false);
      expect(space.prevented).toBe(false);
      expect(keyboard.read()).toEqual({ moveX: 0, moveZ: 0, action: false });
    }
  });

  it('släpper alla tangenter när fönstret tappar fokus', () => {
    const { target, keyboard } = setup();
    target.emit('keydown', keyEvent('KeyD'));
    target.emit('keydown', keyEvent('Space'));
    target.emit('blur');
    expect(keyboard.read()).toEqual({ moveX: 0, moveZ: 0, action: false });
  });

  it('släpper alla tangenter när dokumentet blir dolt, men inte när det visas igen', () => {
    const { target, doc, keyboard } = setup();
    target.emit('keydown', keyEvent('KeyD'));
    doc.hidden = false;
    doc.emit('visibilitychange');
    expect(keyboard.read()).toMatchObject({ moveX: 1 });
    doc.hidden = true;
    doc.emit('visibilitychange');
    expect(keyboard.read()).toEqual({ moveX: 0, moveZ: 0, action: false });
  });

  it('släpper alla tangenter när snabbmenyn öppnas', () => {
    const { target, keyboard } = setup();
    target.emit('keydown', keyEvent('KeyW'));
    target.emit('contextmenu');
    expect(keyboard.read()).toEqual({ moveX: 0, moveZ: 0, action: false });
  });
});
