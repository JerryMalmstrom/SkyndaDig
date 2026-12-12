import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { combineInputs } from '../src/input/input';
import { keysToInput } from '../src/input/keyboard';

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
