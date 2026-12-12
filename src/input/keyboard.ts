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

/** Det lilla av en tangenthändelse som Keyboard använder. */
export interface KeyLike {
  code: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
  preventDefault(): void;
}

/** Det som tangenterna lyssnas på: fönstret i spelet, ett enkelt falskt mål i testerna. */
export interface KeyTarget {
  addEventListener(type: 'keydown' | 'keyup', listener: (event: KeyLike) => void): void;
  addEventListener(type: 'blur' | 'contextmenu', listener: () => void): void;
}

/** Dokumentet, eller något som liknar det, som berättar när sidan blir dold. */
export interface VisibilityTarget {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
}

const INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA']);

/** Knappar, länkar och textfält ska få behålla sina egna tangenter. */
function isInteractive(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) return false;
  const element = target as { tagName?: unknown; isContentEditable?: unknown };
  if (element.isContentEditable === true) return true;
  return typeof element.tagName === 'string' && INTERACTIVE_TAGS.has(element.tagName.toUpperCase());
}

export class Keyboard {
  private readonly keys = new Set<string>();

  /**
   * @param target Fönstret som tangenterna lyssnas på.
   * @param doc Dokumentet som säger till när sidan blir dold. Utelämnas det används
   *   webbläsarens dokument om det finns (i testerna, som körs utan webbläsare, finns inget).
   */
  constructor(
    target: KeyTarget,
    doc: VisibilityTarget | undefined = typeof document === 'undefined' ? undefined : document,
  ) {
    const release = (): void => this.keys.clear();

    target.addEventListener('keydown', (event) => {
      const shortcut = event.ctrlKey === true || event.altKey === true || event.metaKey === true;
      // Ett inhållet Mellanslag får aldrig nå en knapp. Annars händer detta: spelaren håller
      // in Mellanslag när tiden tar slut, resultatskärmens knapp får fokus, autorepetitionen
      // "trycker ned" knappen och när spelaren släpper tangenten startar en ny runda direkt.
      const heldSpace = event.code === 'Space' && event.repeat === true;
      const ours = !shortcut && !isInteractive(event.target);
      if (PREVENT_DEFAULT.has(event.code) && (heldSpace || ours)) event.preventDefault();
      // Ctrl+S och liknande är webbläsarens kortkommandon, inte styrning av figuren.
      if (!shortcut) this.keys.add(event.code);
    });
    target.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    // När fönstret tappar fokus, sidan blir dold eller snabbmenyn öppnas kommer inga
    // keyup-händelser. Släpp allt så att figuren inte springer vidare av sig själv.
    target.addEventListener('blur', release);
    target.addEventListener('contextmenu', release);
    doc?.addEventListener('visibilitychange', () => {
      if (doc.hidden) release();
    });
  }

  read(): InputState {
    return keysToInput(this.keys);
  }
}
