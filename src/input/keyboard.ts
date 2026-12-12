import type { InputState } from '../sim/types';

/** Styrka som skickas när Shift hålls in. Måste ligga under CONFIG.player.walkThreshold. */
const CAREFUL_STRENGTH = 0.5;

const PREVENT_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Ren funktion: vilka tangenter som är nedtryckta → inmatning till spelet. */
export function keysToInput(keys: ReadonlySet<string>): InputState {
  let x = 0;
  let z = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;

  const length = Math.hypot(x, z);
  if (length > 0) {
    const careful = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const strength = careful ? CAREFUL_STRENGTH : 1;
    x = (x / length) * strength;
    z = (z / length) * strength;
  }
  return { moveX: x, moveZ: z, action: keys.has('Space') || keys.has('KeyE') };
}

export class Keyboard {
  private readonly keys = new Set<string>();

  constructor(target: Window) {
    target.addEventListener('keydown', (event) => {
      if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();
      this.keys.add(event.code);
    });
    target.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    target.addEventListener('blur', () => this.keys.clear());
  }

  read(): InputState {
    return keysToInput(this.keys);
  }
}
