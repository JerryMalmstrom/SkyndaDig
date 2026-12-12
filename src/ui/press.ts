/** Det lilla av en pekar- eller klickhändelse som onPress använder. */
export interface PressEvent {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
}

/** Det lilla av en knapp som onPress behöver, så att den går att testa utan webbläsare. */
export interface PressTarget {
  addEventListener(
    type: 'pointerdown' | 'pointerup' | 'pointercancel',
    listener: (event: PressEvent) => void,
  ): void;
  addEventListener(type: 'click', listener: () => void): void;
  getBoundingClientRect(): { left: number; right: number; top: number; bottom: number };
}

/** Så länge efter ett fingertryck väntar knappen på webbläsarens klick för samma tryck (ms). */
const SAME_PRESS_MS = 700;

/**
 * Anropar `handler` när knappen trycks: med mus, tangentbord eller finger.
 *
 * Ett vanligt `click` räcker inte på pekskärm. Ligger en tumme kvar på spaken när rundan
 * tar slut skickar webbläsaren inget klick för nästa finger, och då gick "Spela igen" inte
 * att trycka på. Därför räknas också ett finger som sätts ned på knappen och lyfts där.
 * Klicket som webbläsaren oftast skickar efteråt räknas inte en gång till: efter ett lyckat
 * fingertryck sväljs nästa klick. Kommer det inget klick glöms det efter en kort stund.
 * Händelsernas tidsstämplar används inte, eftersom webbläsare inte räknar dem likadant.
 */
export function onPress(button: PressTarget, handler: () => void): void {
  let finger: number | null = null;
  let swallowClick = false;
  let forget: ReturnType<typeof setTimeout> | undefined;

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
    swallowClick = true;
    clearTimeout(forget);
    forget = setTimeout(() => {
      swallowClick = false;
    }, SAME_PRESS_MS);
    handler();
  });
  button.addEventListener('click', () => {
    if (swallowClick) {
      swallowClick = false;
      clearTimeout(forget);
      return;
    }
    handler();
  });
}
