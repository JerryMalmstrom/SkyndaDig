import { expect, test, type Locator, type Page } from '@playwright/test';

/** En kort runda (?tid=10) så att testerna hinner se den ta slut. */
const SHORT_ROUND = '/?seed=1&tid=10';

/** Det testerna behöver veta om spelets tillstånd. */
const game = (page: Page) =>
  page.evaluate(() => {
    const s = window.__game!.state;
    return {
      phase: s.phase,
      timeLeft: s.timeLeft,
      player: { pos: { ...s.player.pos } },
      action: { ...s.action },
    };
  });
const phase = (page: Page) => page.evaluate(() => window.__game!.state.phase);
/** Hur långt första uppgiften (Ta av utrustningen) har kommit: 0–1, och 1 när den är klar. */
const undressProgress = (page: Page) =>
  page.evaluate(() => {
    const s = window.__game!.state;
    return s.tasks.undress ? 1 : s.action.progress;
  });
const playButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Spela', exact: true });
const againButton = (page: Page): Locator => page.getByRole('button', { name: 'Spela igen' });

/** Låter klockan gå ut strax, för tester som inte handlar om själva väntan. */
const endRoundSoon = (page: Page) =>
  page.evaluate(() => {
    window.__game!.state.timeLeft = 0.2;
  });

type Box = { x: number; y: number; width: number; height: number };

async function box(locator: Locator): Promise<Box> {
  const result = await locator.boundingBox();
  if (!result) throw new Error('elementet syns inte');
  return result;
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('spelet laddar, startar och figuren går att styra', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?seed=1');
  await expect(page.getByRole('heading', { name: 'Skynda dig!' })).toBeVisible();

  await playButton(page).click();
  await expect(page.locator('.hud-timer')).toBeVisible();
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Ta av utrustningen');

  const xBefore = (await game(page)).player.pos.x;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await game(page)).player.pos.x).toBeGreaterThan(xBefore + 0.5);
  await page.keyboard.up('KeyD');

  expect(errors).toEqual([]);
});

test('en uppgift går att utföra med mellanslag', async ({ page }) => {
  await page.goto('/?seed=1');
  await playButton(page).click();

  await expect(page.locator('.hud-prompt')).toBeVisible();
  await page.keyboard.down('Space');
  // Uppgiften är ett moment: omväxlande vänster och höger medan mellanslag hålls in.
  // Varje tangent hålls tills spelet har räknat trycket, så att testet tål låg bildfrekvens.
  for (let i = 0; (await undressProgress(page)) < 1; i++) {
    expect(i, 'momentet borde vara klart efter tolv tryck').toBeLessThan(12);
    const before = await undressProgress(page);
    const key = i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(key);
    await expect.poll(() => undressProgress(page)).toBeGreaterThan(before);
    await page.keyboard.up(key);
  }
  await expect(page.locator('.hud-list li').first()).toHaveClass(/is-done/);
  await page.keyboard.up('Space');
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Packa trunken');
});

test('menyn går att starta från tangentbordet', async ({ page }) => {
  await page.goto(SHORT_ROUND);
  await expect(playButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => phase(page)).toBe('playing');
  // Knappen syns inte längre och ska inte ha kvar fokus.
  await expect(playButton(page)).toBeHidden();
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
});

test('tiden tar slut, förlusten visas och Spela igen startar en ny runda', async ({ page }) => {
  await page.goto(SHORT_ROUND);
  await expect(page.getByText('bilen går om 10 sekunder')).toBeVisible();
  await playButton(page).click();
  await expect(page.locator('.hud-timer')).toHaveText(/^0:(10|09)$/);

  await expect(page.getByRole('heading', { name: 'Bilen åkte utan dig!' })).toBeVisible({
    timeout: 15_000,
  });
  expect(await phase(page)).toBe('lost');
  await expect(page.getByText('Du hann med 0 av 7 uppgifter')).toBeVisible();
  await expect(page.getByText('Runda nr 1', { exact: true })).toBeVisible();
  await expect(page.locator('.hud-timer')).toBeHidden();
  await expect(againButton(page)).toBeFocused();

  await againButton(page).click();
  await expect(againButton(page)).toBeHidden();
  const state = await game(page);
  expect(state.phase).toBe('playing');
  expect(state.timeLeft).toBeGreaterThan(9);
  expect(state.timeLeft).toBeLessThanOrEqual(10);
  await expect(page.locator('.hud-timer')).toBeVisible();
});

test('Mellanslag som hålls in över rundans slut startar inte en ny runda', async ({ page }) => {
  await page.goto(SHORT_ROUND);
  await playButton(page).click();

  await page.keyboard.down('Space');
  await expect(againButton(page)).toBeVisible({ timeout: 15_000 });
  await expect(againButton(page)).toBeFocused();
  // Tangenten hålls fortfarande in: webbläsaren upprepar den mot knappen som nu har fokus.
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');

  // Ge en felaktig omstart tid att hända innan vi tittar.
  await page.waitForTimeout(400);
  expect(await phase(page)).toBe('lost');
  await expect(againButton(page)).toBeVisible();

  // Ett nytt tryck på Mellanslag startar däremot nästa runda.
  await page.keyboard.press('Space');
  await expect.poll(() => phase(page)).toBe('playing');
  await expect(againButton(page)).toBeHidden();
});

test('Enter på resultatskärmen startar en ny runda', async ({ page }) => {
  await page.goto(SHORT_ROUND);
  await playButton(page).click();
  await endRoundSoon(page);
  await expect(againButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => phase(page)).toBe('playing');
});

test('ljudknappen finns på båda skärmarna och delar läge', async ({ page }) => {
  await page.goto(SHORT_ROUND);
  await page.getByRole('button', { name: 'Ljud: på' }).click();
  await expect(page.getByRole('button', { name: 'Ljud: av' })).toBeVisible();

  await playButton(page).click();
  await endRoundSoon(page);
  await expect(againButton(page)).toBeVisible();
  await page.getByRole('button', { name: 'Ljud: av' }).click();
  await expect(page.getByRole('button', { name: 'Ljud: på' })).toBeVisible();
  // Ljudknappen startar ingen runda.
  expect(await phase(page)).toBe('lost');
});

test.describe('när 3D-grafiken inte går att starta', () => {
  const MESSAGE = 'Din webbläsare kan tyvärr inte visa 3D-grafik';

  test('utan WebGL 2 visas ett meddelande i stället för spelet', async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      const fake = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        // WebGL 1 finns kvar, men det räcker inte för Three.js.
        return type === 'webgl2' ? null : Reflect.apply(real, this, [type, ...rest]);
      };
      HTMLCanvasElement.prototype.getContext = fake as typeof real;
    });
    await page.goto('/?seed=1');
    await expect(page.getByText(MESSAGE)).toBeVisible();
    await expect(playButton(page)).toHaveCount(0);
  });

  test('går starten sönder visas samma meddelande, inte en tom sida', async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      let calls = 0;
      const fake = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        // Första frågan (kontrollen) får ja, men sedan går det inte att skapa någon 3D-yta.
        if (type.startsWith('webgl') && calls++ > 0) return null;
        return Reflect.apply(real, this, [type, ...rest]);
      };
      HTMLCanvasElement.prototype.getContext = fake as typeof real;
    });
    await page.goto('/?seed=1');
    await expect(page.getByText(MESSAGE)).toBeVisible();
    await expect(playButton(page)).toHaveCount(0);
  });
});

test.describe('när 3D-bilden startar men förblir tom', () => {
  const NOTICE = '.notice';

  /** Väntar tills spelet har hunnit kontrollera bilden (den görs efter 30 bilder). */
  const afterCheck = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let left = 45;
          const tick = (): void => {
            if (--left <= 0) resolve();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );

  /** Gör att ingenting ritas, som på en dator där grafikkortet inte fungerar med spelet. */
  const drawNothing = (page: Page) =>
    page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      gl.drawElements = () => {};
      gl.drawArrays = () => {};
      gl.drawElementsInstanced = () => {};
      gl.drawArraysInstanced = () => {};
      gl.drawRangeElements = () => {};
    });

  test('en fungerande 3D-bild ger inget besked', async ({ page }) => {
    await page.goto('/?seed=1');
    await afterCheck(page);
    await expect(page.locator(NOTICE)).toHaveCount(0);
  });

  test('enkel grafik fungerar och ger inget besked', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/?seed=1&grafik=enkel');
    await afterCheck(page);
    await expect(page.locator(NOTICE)).toHaveCount(0);
    await playButton(page).click();
    expect(await phase(page)).toBe('playing');
    expect(errors).toEqual([]);
  });

  test('en tom bild ger ett besked med länk till enkel grafik', async ({ page }) => {
    await drawNothing(page);
    await page.goto('/?seed=1&tid=60');
    await expect(page.locator(NOTICE)).toContainText('ser tom ut');
    const link = page.getByRole('link', { name: 'Prova enkel grafik' });
    await expect(link).toHaveAttribute('href', '?seed=1&tid=60&grafik=enkel');
    // Beskedet ligger ovanpå menyn, så att det går att läsa och klicka på.
    await link.click();
    await expect(page).toHaveURL(/grafik=enkel/);
  });

  test('är bilden tom även med enkel grafik föreslås en annan webbläsare', async ({ page }) => {
    await drawNothing(page);
    await page.goto('/?grafik=enkel');
    await expect(page.locator(NOTICE)).toContainText('annan webbläsare');
    await expect(page.getByRole('link', { name: 'Prova enkel grafik' })).toHaveCount(0);
  });
});

test.describe('diagnossidan och grafiklägena', () => {
  const REPORT = '.diagnosis pre';

  /** Färgerna på en rad i rapporten, t.ex. "Färger (r,g,b,alfa) i ytan sedd som bild: 1,2,3,255 | 4,5,6,255". */
  const colors = async (page: Page, label: string): Promise<string[]> => {
    const text = (await page.locator(REPORT).textContent()) ?? '';
    const line = text.split('\n').find((row) => row.startsWith(`${label}:`)) ?? '';
    return line
      .slice(label.length + 1)
      .split('|')
      .map((color) => color.trim())
      .filter((color) => color !== '');
  };
  const showsRoom = (found: string[]): boolean =>
    found.length > 0 &&
    found.every((color) => color.endsWith(',255')) &&
    found.some((color) => color !== '30,41,59,255' && color !== '0,0,0,255');

  test('utan ?diagnos=1 visas ingen diagnosruta', async ({ page }) => {
    await page.goto('/?seed=1');
    await page.waitForTimeout(1000);
    await expect(page.locator('.diagnosis')).toHaveCount(0);
  });

  for (const mode of ['full', 'enkel']) {
    test(`grafikläget ${mode} visar rummet, och rapporten säger det`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(mode === 'full' ? '/?seed=1&diagnos=1' : `/?seed=1&diagnos=1&grafik=${mode}`);
      await expect(page.locator(REPORT)).toContainText(`Grafikläge: ${mode}`);
      await expect(page.locator(REPORT)).toContainText('WebGL-kontext förlorad: false');
      expect(showsRoom(await colors(page, 'Färger (r,g,b,alfa) som WebGL ritade'))).toBe(true);
      expect(showsRoom(await colors(page, 'Färger (r,g,b,alfa) i ytan sedd som bild'))).toBe(true);
      // En länk per grafikläge, och det som används är markerat.
      await expect(page.locator('.diagnosis a')).toHaveCount(2);
      await expect(page.locator('.diagnosis a', { hasText: '▶' })).toHaveCount(1);
      // Spelet går fortfarande att starta i det här läget.
      await playButton(page).click();
      expect(await phase(page)).toBe('playing');
      await page.keyboard.down('KeyD');
      await expect.poll(async () => (await game(page)).player.pos.x).toBeGreaterThan(0.5);
      await page.keyboard.up('KeyD');
      expect(errors).toEqual([]);
    });
  }

  test('länkarna byter grafikläge och stannar på diagnossidan', async ({ page }) => {
    await page.goto('/?seed=1&diagnos=1');
    await page.getByRole('link', { name: 'Enkel grafik' }).click();
    await expect(page).toHaveURL(/diagnos=1/);
    await expect(page).toHaveURL(/grafik=enkel/);
    await expect(page.locator(REPORT)).toContainText('Grafikläge: enkel');
  });
});

test.describe('stående mobil med pekskärm', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('menyns kort ryms på skärmen', async ({ page }) => {
    await page.goto('/?seed=1');
    const card = await box(page.locator('.screen-card').first());
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.y).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(390);
    expect(card.y + card.height).toBeLessThanOrEqual(844);
    // Inget i kortet sticker ut åt sidan.
    const play = await box(playButton(page));
    expect(play.x).toBeGreaterThanOrEqual(card.x);
    expect(play.x + play.width).toBeLessThanOrEqual(card.x + card.width);
  });

  test('handlingsrutan ligger inte ovanpå spaken eller GÖR-knappen', async ({ page }) => {
    await page.goto('/?seed=1');
    await playButton(page).tap();

    // Spelaren startar vid sin plats, så "Ta av utrustningen" går att göra direkt.
    const prompt = page.locator('.hud-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('Ta av utrustningen');
    await expect(page.locator('.touch-stick')).toBeVisible();
    await expect(page.locator('.touch-action')).toBeVisible();

    const promptBox = await box(prompt);
    expect(overlaps(promptBox, await box(page.locator('.touch-stick')))).toBe(false);
    expect(overlaps(promptBox, await box(page.locator('.touch-action')))).toBe(false);
    expect(promptBox.x).toBeGreaterThanOrEqual(0);
    expect(promptBox.x + promptBox.width).toBeLessThanOrEqual(390);
  });

  test('ett finger på GÖR-knappen ger framsteg på första uppgiften', async ({ page }) => {
    await page.goto('/?seed=1');
    await playButton(page).tap();
    await expect(page.locator('.hud-prompt')).toBeVisible();

    // Playwrights tap släpper direkt. Här måste fingret ligga kvar, så touchhändelserna
    // skickas via Chromiums felsökningsprotokoll.
    const button = await box(page.locator('.touch-action'));
    const finger = { id: 1, x: button.x + button.width / 2, y: button.y + button.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });

    await expect(page.locator('.touch-action')).toHaveClass(/is-down/);
    await expect.poll(async () => (await game(page)).action.label).toBe('Ta av utrustningen');

    // Uppgiften är ett moment: tummen för spaken omväxlande åt vänster och höger medan
    // fingret ligger kvar på knappen.
    const stick = await box(page.locator('.touch-stick'));
    const thumbAt = (side: -1 | 1) => ({
      id: 2,
      x: stick.x + stick.width / 2 + side * 40,
      y: stick.y + stick.height / 2,
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger, thumbAt(-1)] });
    for (const side of [1, -1, 1] as const) {
      const before = (await game(page)).action.progress;
      await expect.poll(async () => (await game(page)).action.progress).toBeGreaterThan(0);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finger, thumbAt(side)] });
      await expect.poll(async () => (await game(page)).action.progress).toBeGreaterThan(before);
    }
    await expect.poll(async () => (await game(page)).action.progress).toBeGreaterThan(0.3);
    // Figuren står still medan momentet pågår, fast spaken rörs.
    expect((await game(page)).player.pos).toEqual({ x: 0, z: -3 });

    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('.touch-action')).not.toHaveClass(/is-down/);
    await expect.poll(async () => (await game(page)).action.progress).toBe(0);
  });

  test('Spela igen går att trycka på medan en tumme ligger kvar på spaken', async ({ page }) => {
    await page.goto(SHORT_ROUND);
    await playButton(page).tap();

    const stick = await box(page.locator('.touch-stick'));
    const thumb = { id: 1, x: stick.x + stick.width / 2 + 30, y: stick.y + stick.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
    await expect.poll(async () => (await game(page)).player.pos.x).toBeGreaterThan(0.3);

    await endRoundSoon(page);
    await expect(againButton(page)).toBeVisible();
    await expect(page.locator('.touch-stick')).toBeHidden();

    // Tummen ligger kvar. Ett andra finger trycker på knappen: det ger inget klick i webbläsaren.
    const again = await box(againButton(page));
    const finger = { id: 2, x: again.x + again.width / 2, y: again.y + again.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, finger] });
    // touchEnd lyfter de fingrar som räknas upp.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [finger] });

    await expect.poll(() => phase(page)).toBe('playing');
    await expect(againButton(page)).toBeHidden();
    // Den nya rundan börjar med spaken i vila, fast tummen aldrig lyftes.
    const state = await game(page);
    expect(state.timeLeft).toBeGreaterThan(9);
    expect(state.player.pos.x).toBe(0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });

  test('ljudknappen växlar en gång per tryck, även med en tumme kvar på spaken', async ({ page }) => {
    await page.goto(SHORT_ROUND);
    const soundOn = page.getByRole('button', { name: 'Ljud: på' });
    const soundOff = page.getByRole('button', { name: 'Ljud: av' });

    // Ett vanligt tryck ger både pekarhändelser och ett klick. Ljudet växlar ändå bara en gång.
    await soundOn.tap();
    await expect(soundOff).toBeVisible();
    await page.waitForTimeout(300);
    await expect(soundOff).toBeVisible();

    await playButton(page).tap();
    const stick = await box(page.locator('.touch-stick'));
    const thumb = { id: 1, x: stick.x + stick.width / 2 + 30, y: stick.y + stick.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
    await endRoundSoon(page);
    await expect(againButton(page)).toBeVisible();

    // Tummen ligger kvar. Ett andra finger på ljudknappen ger inget klick i webbläsaren.
    const sound = await box(soundOff);
    const finger = { id: 2, x: sound.x + sound.width / 2, y: sound.y + sound.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, finger] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [finger] });
    await expect(soundOn).toBeVisible();
    // Inte två gånger: efter en stund står det fortfarande "på".
    await page.waitForTimeout(900);
    await expect(soundOn).toBeVisible();

    // Och en gång till med samma finger växlar tillbaka.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, finger] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [finger] });
    await expect(soundOff).toBeVisible();
    // Ljudknappen startar ingen runda.
    expect(await phase(page)).toBe('lost');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });

  test('en tappad pekare släpps när fönstret tappar fokus eller sidan göms', async ({ page }) => {
    await page.goto('/?seed=1');
    await playButton(page).tap();
    await expect(page.locator('.hud-prompt')).toBeVisible();

    const stick = await box(page.locator('.touch-stick'));
    const button = await box(page.locator('.touch-action'));
    const middle = { x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 };
    const thumb = { id: 1, x: middle.x + 30, y: middle.y };
    const finger = { id: 2, x: button.x + button.width / 2, y: button.y + button.height / 2 };
    const knob = page.locator('.touch-knob');
    const action = page.locator('.touch-action');
    const cdp = await page.context().newCDPSession(page);

    // En tumme på spaken och ett finger på GÖR-knappen. Ingen av dem lyfts någonsin.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, finger] });
    await expect(action).toHaveClass(/is-down/);
    await expect(knob).toHaveAttribute('style', /translate/);

    // Fönstret tappar fokus: båda kontrollerna släpper och går till vila.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(action).not.toHaveClass(/is-down/);
    await expect(knob).not.toHaveAttribute('style', /translate/);
    await expect.poll(async () => (await game(page)).action.progress).toBe(0);
    const stopped = (await game(page)).player.pos.x;
    await page.waitForTimeout(300);
    expect((await game(page)).player.pos.x).toBe(stopped);

    // Ett nytt finger kan ta spaken, fast den gamla tummen aldrig lyftes.
    const other = { id: 3, x: middle.x - 40, y: middle.y };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [thumb, finger, other],
    });
    await expect.poll(async () => (await game(page)).player.pos.x).toBeLessThan(stopped - 0.3);

    // Sidan göms (fliken byts, telefonen låses): samma sak.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(knob).not.toHaveAttribute('style', /translate/);
    const stoppedAgain = (await game(page)).player.pos.x;
    await page.waitForTimeout(300);
    expect((await game(page)).player.pos.x).toBe(stoppedAgain);

    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
});

// Små skärmar: inget i gränssnittet får krocka eller hamna utanför skärmen. Prövas med det
// värsta fallet: lång bubbla, långt tips och lång handlingsruta på samma gång. Pratbubblan
// följer figuren och ligger i ett eget lager under handlingsrutan och kontrollerna: den ska
// hålla sig innanför skärmen, men får ligga över rummet och checklistan.
for (const size of [
  { width: 320, height: 568 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
]) {
  test.describe(`liten skärm med pekskärm, ${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    /** Håller kvar ett läge där bubblan, tipset och handlingsrutan syns samtidigt. */
    const showEverything = (page: Page) =>
      page.evaluate(() => {
        const game = window.__game!;
        const update = game.update.bind(game);
        game.update = (dt, input) => {
          const s = game.state;
          s.timeLeft = 62;
          s.parent.schedule = [];
          s.chatty.schedule = [];
          // Alla duschar upptagna ger det längsta tipset.
          s.tasks.undress = s.tasks.packTrunk = true;
          for (const booth of s.showers.booths) {
            booth.occupant = 'npc';
            booth.busyLeft = 100;
          }
          // Vid hörnet intill dörren står den längsta texten i handlingsrutan.
          s.sock.found = false;
          s.sock.searched = s.sock.searched.map(() => false);
          s.player.pos = { x: -6.3, z: -3.6 };
          update(dt, input);
          // Den längsta repliken i spelet, så som den skickas när man letat förgäves.
          s.events.push({ type: 'searchedEmpty', line: 'Usch, bara Elias svettiga handskar.' });
        };
      });

    test('inget krockar eller hamnar utanför, och bubblan håller sig innanför skärmen', async ({
      page,
    }) => {
      await page.goto('/?seed=1');
      await playButton(page).tap();
      await expect(page.locator('.hud-timer')).toBeVisible();
      await showEverything(page);

      const parts = {
        klockan: page.locator('.hud-timer'),
        checklistan: page.locator('.hud-list'),
        tipset: page.locator('.hud-hint'),
        handlingsrutan: page.locator('.hud-prompt'),
        spaken: page.locator('.touch-stick'),
        knappen: page.locator('.touch-action'),
      };
      const bubble = page.locator('.bubble--player');
      await expect(bubble).toHaveText('Usch, bara Elias svettiga handskar.');
      const bubbleBox = await box(bubble);
      expect(bubbleBox.x).toBeGreaterThanOrEqual(0);
      expect(bubbleBox.y).toBeGreaterThanOrEqual(0);
      expect(bubbleBox.x + bubbleBox.width).toBeLessThanOrEqual(size.width);
      expect(bubbleBox.y + bubbleBox.height).toBeLessThanOrEqual(size.height);
      await expect(parts.tipset).toContainText('Alla duschar är upptagna');
      await expect(parts.handlingsrutan).toContainText('Leta i hörnet vid dörren');
      await expect(parts.checklistan.locator('li.is-next')).toHaveText('Duscha');
      await expect(parts.checklistan).toContainText('Strumpor: 1/2');

      const boxes = new Map<string, Box>();
      for (const [name, locator] of Object.entries(parts)) {
        await expect(locator, name).toBeVisible();
        boxes.set(name, await box(locator));
      }

      const names = [...boxes.keys()];
      for (const [i, a] of names.entries()) {
        const first = boxes.get(a)!;
        expect(first.x, `${a} sticker ut till vänster`).toBeGreaterThanOrEqual(0);
        expect(first.y, `${a} sticker ut upptill`).toBeGreaterThanOrEqual(0);
        expect(first.x + first.width, `${a} sticker ut till höger`).toBeLessThanOrEqual(size.width);
        expect(first.y + first.height, `${a} sticker ut nedtill`).toBeLessThanOrEqual(size.height);
        for (const b of names.slice(i + 1)) {
          expect(overlaps(first, boxes.get(b)!), `${a} och ${b} krockar`).toBe(false);
        }
      }
    });
  });
}
