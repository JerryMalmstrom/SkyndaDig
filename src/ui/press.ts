/** Det lilla av en pekar- eller klickhändelse som onPress använder. */
export interface PressEvent {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  timeStamp: number;
}

/** Det lilla av en knapp som onPress behöver, så att den går att testa utan webbläsare. */
export interface PressTarget {
  addEventListener(
    type: 'pointerdown' | 'pointerup' | 'pointercancel',
    listener: (event: PressEvent) => void,
  ): void;
  addEventListener(type: 'click', listener: (event: { timeStamp: number }) => void): void;
  getBoundingClientRect(): { left: number; right: number; top: number; bottom: number };
}

/** Så länge efter ett fingertryck räknas webbläsarens klick som samma tryck (ms). */
const SAME_PRESS_MS = 700;

/**
 * Anropar `handler` när knappen trycks: med mus, tangentbord eller finger.
 *
 * Ett vanligt `click` räcker inte på pekskärm. Ligger en tumme kvar på spaken när rundan
 * tar slut skickar webbläsaren inget klick för nästa finger, och då gick "Spela igen" inte
 * att trycka på. Därför räknas också ett finger som sätts ned på knappen och lyfts där.
 * Klicket som webbläsaren oftast skickar efteråt räknas inte en gång till.
 */
export function onPress(button: PressTarget, handler: () => void): void {
  let finger: number | null = null;
  let pressedAt = -Infinity;

  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') finger = event.pointerId;
  });
  button.addEventListener('pointercancel', (event) => {
    if (event.pointerId === finger) finger = null;
  });
  button.addEventListener('pointerup', (event) => {
    if (event.pointerId !== finger) return;
    finger = null;
    const rect = button.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!inside) return;
    pressedAt = event.timeStamp;
    handler();
  });
  button.addEventListener('click', (event) => {
    const sincePress = event.timeStamp - pressedAt;
    if (sincePress >= 0 && sincePress < SAME_PRESS_MS) return;
    handler();
  });
}
