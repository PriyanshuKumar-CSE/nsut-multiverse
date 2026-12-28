import type { Page } from '@playwright/test';
import { SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { drag, game, openGame, press, tap, waitFor } from './play';

/** Waits for what is behind a Portal, and says whether its Mission is ready to play. */
async function waitForDimension(page: Page, id: string): Promise<{ isReady: boolean }> {
  const screens = new RegExp(`^(under-construction:${id}|how-to-play)$`);
  await expect(async () => {
    await page.clock.runFor(100);
    await expect(game(page)).toHaveAttribute('data-scene', screens, { timeout: 100 });
  }).toPass({ timeout: 8000 });
  await page.clock.runFor(500); // menus wait for a quiet moment
  return { isReady: (await game(page).getAttribute('data-scene')) === 'how-to-play' };
}

test('the player walks to a Portal by keyboard and comes back beside it', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');

  await press(page, 'ArrowLeft', 2600);
  const { isReady } = await waitForDimension(page, 'apj');
  if (isReady) await press(page, 'ArrowDown'); // from Start to Leave
  await press(page, 'Enter');
  await waitFor(page, 'hub');

  // Standing just below the same Portal, so a short walk up goes back in.
  await press(page, 'w', 400);
  await waitForDimension(page, 'apj');
});

test('buildings stop the player', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');

  // The canteen is straight below the start, with its Portal on the far side.
  await press(page, 'ArrowDown', 2600);
  await expect(game(page)).toHaveAttribute('data-scene', 'hub');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('the player walks to a Portal by thumbstick', async ({ page }) => {
    await openGame(page);
    await tap(page, { x: SCREEN.width / 2, y: 430 });
    await waitFor(page, 'hub');

    await drag(page, { x: 200, y: 400 }, { x: 290, y: 400 }, 2600);
    const { isReady } = await waitForDimension(page, 'tnp');
    await tap(page, { x: SCREEN.width / 2, y: isReady ? 476 : 420 }); // Leave
    await waitFor(page, 'hub');
  });
});
