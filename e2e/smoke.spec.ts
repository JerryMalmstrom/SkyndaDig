import { expect, test } from '@playwright/test';

test('spelet laddar, startar och figuren går att styra', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?seed=1');
  await expect(page.getByRole('heading', { name: 'Skynda dig!' })).toBeVisible();

  await page.getByRole('button', { name: 'Spela' }).click();
  await expect(page.locator('.hud-timer')).toBeVisible();
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Ta av utrustningen');

  const xBefore = await page.evaluate(() => (window as any).__game.state.player.pos.x);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  const xAfter = await page.evaluate(() => (window as any).__game.state.player.pos.x);
  expect(xAfter).toBeGreaterThan(xBefore + 0.5);

  expect(errors).toEqual([]);
});

test('en uppgift går att utföra med mellanslag', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByRole('button', { name: 'Spela' }).click();

  await expect(page.locator('.hud-prompt')).toBeVisible();
  await page.keyboard.down('Space');
  await expect(page.locator('.hud-list li').first()).toHaveClass(/is-done/, { timeout: 8000 });
  await page.keyboard.up('Space');
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Packa trunken');
});
