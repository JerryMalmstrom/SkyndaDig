import type { InputState } from '../sim/types';

/** Slår ihop två inmatningskällor: starkast rörelse vinner, handlingsknappen räcker från en. */
export function combineInputs(a: InputState, b: InputState): InputState {
  const useB = Math.hypot(b.moveX, b.moveZ) > Math.hypot(a.moveX, a.moveZ);
  return {
    moveX: useB ? b.moveX : a.moveX,
    moveZ: useB ? b.moveZ : a.moveZ,
    action: a.action || b.action,
  };
}
