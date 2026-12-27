import { DIMENSIONS } from '../src/core/dimensions';
import { expect, test } from './game-test';
import { game, openGame, press, waitFor } from './play';

test('the Final Portal stays closed for a new player', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-attendance', /^0\//);
  await press(page, 'ArrowUp', 600);
  await waitFor(page, 'hub');
});

test('a player with enough Attendance graduates and returns to the Hub', async ({ page }) => {
  const won = DIMENSIONS.map(({ id }) => id);
  await page.addInitScript(
    (save) => localStorage.setItem('nsut-multiverse:progress', save),
    JSON.stringify({ aura: 4500, won, titles: {} }),
  );
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  const attendance = await game(page).getAttribute('data-attendance');
  test.skip(attendance === '0/0', 'Starts by itself once the first Dimension is playable');

  await press(page, 'ArrowUp', 600);
  await waitFor(page, 'graduation');
  await expect(game(page)).toHaveAttribute('data-nickname', 'Tester');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
});
