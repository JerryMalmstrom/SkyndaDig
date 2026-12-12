import type { CDPSession, Locator, Page } from '@playwright/test';
import { build } from 'vite';
import type { InputState } from '../src/sim/types';

// Det testerna behöver för att låta boten (page-bot.ts) spela i webbläsaren.

let script: Promise<string> | null = null;

/**
 * Boten som ett skript att ladda i sidan (`page.addScriptTag({ content })`). Den byggs ur
 * samma källkod som enhetstesternas bot, så att webbläsartestet spelar på samma sätt.
 */
export function botScript(): Promise<string> {
  script ??= build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: {
        // Sökvägen till filen bredvid den här, utan Nodes egna moduler (projektet saknar deras typer).
        entry: decodeURIComponent(new URL('./page-bot.ts', import.meta.url).pathname),
        formats: ['iife'],
        name: 'pageBot',
      },
    },
  }).then((result) => {
    const outputs = Array.isArray(result) ? result : [result];
    for (const output of outputs) {
      if (!('output' in output)) continue;
      for (const chunk of output.output) {
        if (chunk.type === 'chunk') return chunk.code;
      }
    }
    throw new Error('boten gick inte att bygga');
  });
  return script;
}

/** Så långt (i pixlar) spaken kan dras från mitten. Samma tal som STICK_RADIUS i touch.ts. */
const STICK_RADIUS = 50;

type Finger = { id: number; x: number; y: number };

async function middle(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('kontrollen syns inte');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Låter boten styra med två fingrar på pekskärmen: en tumme på spaken och ett finger på
 * GÖR-knappen, samtidigt. Fingrarna skickas via Chromiums felsökningsprotokoll, som i de
 * övriga pekskärmstesterna. Anropas när kontrollerna syns, innan boten startas med 'touch'.
 * @returns En funktion som väntar tills alla fingerrörelser som boten har bett om är skickade.
 */
export async function connectTouch(page: Page): Promise<() => Promise<void>> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const stick = await middle(page.locator('.touch-stick'));
  const button = await middle(page.locator('.touch-action'));

  let thumb: Finger | null = null;
  let finger: Finger | null = null;
  // Händelserna skickas en i taget och i ordning, hur tätt boten än ber om dem.
  let queue: Promise<unknown> = Promise.resolve();

  const apply = async (input: InputState): Promise<void> => {
    const wantsThumb = input.moveX !== 0 || input.moveZ !== 0;
    const nextThumb: Finger | null = wantsThumb
      ? { id: 1, x: stick.x + input.moveX * STICK_RADIUS, y: stick.y + input.moveZ * STICK_RADIUS }
      : null;
    const nextFinger: Finger | null = input.action ? { id: 2, ...button } : null;
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const present = (fingers: (Finger | null)[]): Finger[] =>
      fingers.filter((one): one is Finger => one !== null);

    // touchEnd lyfter de fingrar som räknas upp. Lyft först, sätt ned sedan, flytta sist.
    const lifted = present([thumb && !nextThumb ? thumb : null, finger && !nextFinger ? finger : null]);
    if (lifted.length > 0) await send('touchEnd', lifted);
    const kept = present([nextThumb && thumb ? nextThumb : null, nextFinger && finger ? nextFinger : null]);
    const added = present([nextThumb && !thumb ? nextThumb : null, nextFinger && !finger ? nextFinger : null]);
    if (added.length > 0) {
      await send('touchStart', [...kept, ...added]);
    } else if (nextThumb && thumb && (nextThumb.x !== thumb.x || nextThumb.y !== thumb.y)) {
      await send('touchMove', kept);
    }
    thumb = nextThumb;
    finger = nextFinger;
  };

  await page.exposeFunction('__botTouch', (input: InputState) => {
    queue = queue.then(() => apply(input));
  });
  return () => queue.then(() => undefined);
}
