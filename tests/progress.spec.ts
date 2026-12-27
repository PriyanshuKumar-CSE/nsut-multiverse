import { MENU_COLUMNS, SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { game, openGame, press, tap, waitFor } from './play';

test('Aura is saved when the page is refreshed', async ({ page }) => {
  await openGame(page, './?mission=sample&event=none');
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  await press(page, 'Enter');
  await page.clock.runFor(4100);
  await waitFor(page, 'result');
  await expect(game(page)).toHaveAttribute('data-aura', '-300');

  await page.goto('./');
  await waitFor(page, 'title');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-aura', '-300');
});

test('a damaged save starts fresh', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nsut-multiverse:progress', '{"aura":9'));
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-aura', '0');
});

test('Cards and Titles can be viewed by keyboard', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await press(page, 'c');
  await waitFor(page, 'collection:cards');
  await press(page, 'Enter');
  await waitFor(page, 'collection:titles');
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('Cards and Titles can be viewed by touch', async ({ page }) => {
    await openGame(page);
    await tap(page, { x: SCREEN.width / 2, y: 430 });
    await waitFor(page, 'hub');
    await tap(page, { x: SCREEN.width - 60, y: 34 });
    await waitFor(page, 'collection:cards');
    await tap(page, { x: MENU_COLUMNS.left, y: 495 });
    await waitFor(page, 'collection:titles');
    await tap(page, { x: MENU_COLUMNS.right, y: 495 });
    await waitFor(page, 'hub');
  });
});
