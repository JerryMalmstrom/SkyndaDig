import type { InputState } from './types';

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * Så stort utslag krävs minst för att spaken eller tangenterna ska räknas som en riktning.
 * Shift + pil (gå försiktigt) ger precis 0,5 och ska räknas, så gränsen är "minst".
 */
const THRESHOLD = 0.5;

/** Riktningen inmatningen pekar åt, eller null. Utslag på minst 0,5; störst axel vinner. */
export function directionOf(input: InputState): Direction | null {
  const x = Math.abs(input.moveX);
  const z = Math.abs(input.moveZ);
  if (x < THRESHOLD && z < THRESHOLD) return null;
  // Vid exakt lika (rakt diagonalt på tangentbordet) vinner den vågräta axeln.
  if (x >= z) return input.moveX > 0 ? 'right' : 'left';
  // moveZ positivt är mot kameran, alltså nedåt på skärmen.
  return input.moveZ > 0 ? 'down' : 'up';
}

/** Riktningen som just trycktes: `now` har en riktning som `before` inte hade. Annars null. */
export function pressedDirection(before: InputState, now: InputState): Direction | null {
  const direction = directionOf(now);
  return direction !== null && direction !== directionOf(before) ? direction : null;
}
