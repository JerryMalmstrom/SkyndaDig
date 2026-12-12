export interface Vec2 {
  x: number;
  z: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// moveX/moveZ är en riktning på golvet med styrka 0–1.
// Styrka under CONFIG.player.walkThreshold betyder "gå försiktigt".
export interface InputState {
  moveX: number;
  moveZ: number;
  action: boolean;
}

export const NO_INPUT: InputState = { moveX: 0, moveZ: 0, action: false };
