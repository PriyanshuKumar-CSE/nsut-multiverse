import type { Page } from '@playwright/test';
import { DIMENSIONS } from '../src/core/dimensions';
import { expect, test } from './game-test';
import { game, openGame, openGameAsNewPlayer, press, waitFor } from './play';

test('the Final Portal stays closed for a new player', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-attendance', /^0\//);
  await press(page, 'ArrowUp', 600);
  await waitFor(page, 'hub');
});

async function openWithEverythingWon(page: Page): Promise<void> {
  const won = DIMENSIONS.map(({ id }) => id);
  await page.addInitScript(
    (save) => localStorage.setItem('nsut-multiverse:progress', save),
    JSON.stringify({ aura: 4500, won, titles: {} }),
  );
}

async function graduate(page: Page): Promise<void> {
  await waitFor(page, 'hub');
  const attendance = await game(page).getAttribute('data-attendance');
  test.skip(attendance === '0/0', 'Starts by itself once the first Dimension is playable');

  await press(page, 'ArrowUp', 600);
  await waitFor(page, 'graduation');
}

test('a player with enough Attendance graduates and returns to the Hub', async ({ page }) => {
  await openWithEverythingWon(page);
  await openGame(page);
  await press(page, 'Enter');
  await graduate(page);
  await expect(game(page)).toHaveAttribute('data-nickname', 'Tester');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
});

test('a player without a nickname can still graduate', async ({ page }) => {
  await openWithEverythingWon(page);
  await openGameAsNewPlayer(page, './?mission=sample&event=none');
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await graduate(page);
  await expect(game(page)).toHaveAttribute('data-nickname', 'YOU');
});
