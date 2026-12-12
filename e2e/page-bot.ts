import { createBot } from '../tests/bot-player';
import type { InputState } from '../src/sim/types';

// Boten från enhetstesterna (tests/bot-player.ts), paketerad för att köras i sidan. Den läser
// spelets tillstånd en gång per bildruta, precis som i testerna, men i stället för att mata
// spelet direkt trycker den på riktigt: tangenthändelser till fönstret, eller fingrar på
// pekskärmen via testet (se bot.ts). Filen byggs till ett skript av `botScript` i bot.ts.

/** Hur boten trycker: tangentbordet, eller pekskärmen via funktionen `__botTouch`. */
export type BotOutput = 'keys' | 'touch';

export interface PageBot {
  /** Börjar spela rundan som pågår. Slutar av sig själv när rundan är slut. */
  start(output: BotOutput): void;
  /** Antal bildrutor boten har spelat. */
  frames: number;
}

declare global {
  interface Window {
    __bot?: PageBot;
    /** Finns i pekskärmstestet: tar emot det boten vill göra och lägger fingrarna där. */
    __botTouch?: (input: InputState) => void;
  }
}

/** Minsta andel av en riktning som räknas som en tangent: gränsen mellan åtta väderstreck. */
const KEY_SHARE = Math.sin(Math.PI / 8);

/**
 * Tangenterna som motsvarar `input`. Går figuren används WASD, i åtta riktningar. I ett
 * moment (knappen hålls in) används piltangenterna, som instruktionen i momentrutan visar.
 */
function keysFor(input: InputState): Set<string> {
  const keys = new Set<string>();
  const length = Math.hypot(input.moveX, input.moveZ);
  const x = length > 0 ? input.moveX / length : 0;
  const z = length > 0 ? input.moveZ / length : 0;
  const [left, right, up, down] = input.action
    ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    : ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
  if (x < -KEY_SHARE) keys.add(left);
  if (x > KEY_SHARE) keys.add(right);
  if (z < -KEY_SHARE) keys.add(up);
  if (z > KEY_SHARE) keys.add(down);
  if (input.action) keys.add('Space');
  return keys;
}

function sameInput(a: InputState, b: InputState): boolean {
  return a.moveX === b.moveX && a.moveZ === b.moveZ && a.action === b.action;
}

const REST: InputState = { moveX: 0, moveZ: 0, action: false };

const pageBot: PageBot = {
  frames: 0,
  start(output: BotOutput): void {
    const game = window.__game!;
    const round = game.state;
    const bot = createBot();
    const down = new Set<string>();
    let sent: InputState = REST;

    const press = (input: InputState): void => {
      if (output === 'touch') {
        // Två decimaler räcker för spaken, och sparar meddelanden till testet.
        const rounded: InputState = {
          moveX: Math.round(input.moveX * 100) / 100,
          moveZ: Math.round(input.moveZ * 100) / 100,
          action: input.action,
        };
        if (!sameInput(rounded, sent)) window.__botTouch!(rounded);
        sent = rounded;
        return;
      }
      const wanted = keysFor(input);
      for (const code of [...down]) {
        if (wanted.has(code)) continue;
        down.delete(code);
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }));
      }
      for (const code of wanted) {
        if (down.has(code)) continue;
        down.add(code);
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
      }
    };

    const tick = (): void => {
      // Rundan är slut, eller en ny har startat: släpp allt och sluta.
      if (game.state !== round || round.phase !== 'playing') {
        press(REST);
        return;
      }
      press(bot.input(round));
      pageBot.frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
};

window.__bot = pageBot;
