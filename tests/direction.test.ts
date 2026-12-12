import { describe, expect, it } from 'vitest';
import { keysToInput } from '../src/input/keyboard';
import { directionOf, pressedDirection } from '../src/sim/direction';
import { NO_INPUT, type InputState } from '../src/sim/types';

function input(moveX: number, moveZ: number): InputState {
  return { moveX, moveZ, action: true };
}

const LEFT = input(-1, 0);
const RIGHT = input(1, 0);
const UP = input(0, -1);
const DOWN = input(0, 1);

describe('directionOf', () => {
  it('inget utslag och svagt utslag (under 0,5) ger ingen riktning', () => {
    expect(directionOf(NO_INPUT)).toBeNull();
    expect(directionOf(input(0.49, 0))).toBeNull();
    expect(directionOf(input(-0.49, 0))).toBeNull();
    expect(directionOf(input(0, 0.49))).toBeNull();
    expect(directionOf(input(0, -0.49))).toBeNull();
    expect(directionOf(input(0.49, -0.49))).toBeNull();
  });

  it('ett utslag på minst hälften räcker', () => {
    expect(directionOf(input(0.5, 0))).toBe('right');
    expect(directionOf(input(-0.5, 0))).toBe('left');
    expect(directionOf(input(0, 0.5))).toBe('down');
    expect(directionOf(input(0, -0.5))).toBe('up');
    expect(directionOf(input(0.5, -0.5))).toBe('right');
  });

  it('Shift + pil (försiktig gång, styrka 0,5) är också en riktning, så att den fungerar i momenten', () => {
    expect(directionOf(keysToInput(new Set(['ArrowLeft', 'ShiftLeft'])))).toBe('left');
    expect(directionOf(keysToInput(new Set(['KeyS', 'ShiftRight'])))).toBe('down');
    const neutral = keysToInput(new Set(['ShiftLeft', 'Space']));
    const pressed = keysToInput(new Set(['ShiftLeft', 'Space', 'ArrowRight']));
    expect(pressedDirection(neutral, pressed)).toBe('right');
  });

  it('varje riktning känns igen: moveX positivt är höger, moveZ positivt är nedåt', () => {
    expect(directionOf(LEFT)).toBe('left');
    expect(directionOf(RIGHT)).toBe('right');
    expect(directionOf(UP)).toBe('up');
    expect(directionOf(DOWN)).toBe('down');
  });

  it('diagonalt väljs den starkaste axeln, och vid exakt lika vinner den vågräta', () => {
    expect(directionOf(input(0.9, 0.6))).toBe('right');
    expect(directionOf(input(-0.9, -0.6))).toBe('left');
    expect(directionOf(input(0.6, 0.9))).toBe('down');
    expect(directionOf(input(-0.6, -0.9))).toBe('up');
    expect(directionOf(input(0.7, 0.7))).toBe('right');
    expect(directionOf(input(-0.7, 0.7))).toBe('left');
    // Den svagare axeln får gärna ligga under gränsen.
    expect(directionOf(input(0.2, -0.8))).toBe('up');
  });

  it('tangentbordets piltangenter ger var sin riktning', () => {
    expect(directionOf(keysToInput(new Set(['ArrowLeft'])))).toBe('left');
    expect(directionOf(keysToInput(new Set(['KeyD'])))).toBe('right');
    expect(directionOf(keysToInput(new Set(['KeyW'])))).toBe('up');
    expect(directionOf(keysToInput(new Set(['ArrowDown'])))).toBe('down');
    expect(directionOf(keysToInput(new Set(['Space'])))).toBeNull();
  });
});

describe('pressedDirection', () => {
  it('ett tryck är en ny riktning: neutral → vänster, och vänster → höger utan neutral emellan', () => {
    expect(pressedDirection(NO_INPUT, LEFT)).toBe('left');
    expect(pressedDirection(LEFT, RIGHT)).toBe('right');
    expect(pressedDirection(RIGHT, UP)).toBe('up');
    expect(pressedDirection(input(0.3, 0), DOWN)).toBe('down');
  });

  it('en hållen riktning ger inget nytt tryck', () => {
    expect(pressedDirection(LEFT, LEFT)).toBeNull();
    // Starkare utslag åt samma håll är fortfarande samma tryck.
    expect(pressedDirection(input(0.6, 0), input(1, 0.2))).toBeNull();
  });

  it('att släppa ger inget tryck', () => {
    expect(pressedDirection(LEFT, NO_INPUT)).toBeNull();
    expect(pressedDirection(DOWN, input(0, 0.4))).toBeNull();
    expect(pressedDirection(NO_INPUT, NO_INPUT)).toBeNull();
  });

  it('en följd av bildrutor ger ett tryck per nedtryckning', () => {
    const frames = [NO_INPUT, LEFT, LEFT, LEFT, NO_INPUT, LEFT, RIGHT, RIGHT, NO_INPUT];
    const presses = [];
    for (let i = 1; i < frames.length; i++) {
      const pressed = pressedDirection(frames[i - 1], frames[i]);
      if (pressed) presses.push(pressed);
    }
    expect(presses).toEqual(['left', 'left', 'right']);
  });
});
