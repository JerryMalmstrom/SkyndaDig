// Tar skärmbilder av spelet så att utseendet går att granska.
// Kräver att spelet är byggt och att förhandsvisningen körs samtidigt:
//   npm run build
//   node node_modules/vite/bin/vite.js preview --port 4173 --strictPort
// Användning: npm run screenshot
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const URL = process.env.GAME_URL ?? 'http://localhost:4173/?seed=3';
await mkdir('screenshots', { recursive: true });

const browser = await chromium.launch({
  // Programvaru-WebGL så att det fungerar utan grafikkort.
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

/** Klickar på Spela. Returnerar false om menyn inte är byggd ännu. */
async function startRound(page) {
  const play = page.getByRole('button', { name: 'Spela', exact: true });
  if ((await play.count()) === 0) return false;
  await play.click();
  await page.waitForTimeout(600);
  return true;
}

/** `device` är extra inställningar för sidan, t.ex. pekskärm. */
async function capture(name, viewport, prepare, device = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, ...device });
  page.on('pageerror', (error) => console.error(`[${name}] ${error.message}`));
  await page.goto(URL);
  await page.waitForTimeout(800);
  if (prepare && !(await prepare(page))) {
    console.log(`hoppar över ${name}: menyn finns inte ännu`);
  } else {
    await page.screenshot({ path: `screenshots/${name}.png` });
    console.log(`screenshots/${name}.png`);
  }
  await page.close();
}

const desktop = { width: 1280, height: 720 };

await capture('1-start', desktop);
await capture('2-spel', desktop, startRound);
await capture('3-hinder', desktop, async (page) => {
  if (!(await startRound(page))) return false;
  // Tvinga fram föräldern och flytta figurerna så att allt syns på en bild.
  await page.evaluate(() => {
    const s = window.__game.state;
    s.parent.phase = 'watching';
    s.parent.phaseLeft = 8;
    s.player.pos = { x: 5, z: 3 };
    s.tasks.undress = true;
    s.tasks.packTrunk = true;
    s.chatty.pos = { x: 0, z: 1 };
  });
  await page.waitForTimeout(300);
  return true;
});
// Som en telefon, med pekskärm. Annars visas varken spaken eller GÖR-knappen i bilden.
await capture('4-mobil', { width: 390, height: 844 }, startRound, {
  hasTouch: true,
  isMobile: true,
});

await browser.close();
