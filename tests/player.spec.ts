import { SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { game, openGame, openGameAsNewPlayer, press, tap, waitFor } from './play';

test('a new player chooses who they are, and is remembered', async ({ page }) => {
  await openGameAsNewPlayer(page);
  await press(page, 'Enter');
  await waitFor(page, 'choose-player');

  await page.keyboard.type('fuck');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Keep it clean. Pick another nickname.');
  await page.keyboard.type('s');
  await expect(page.getByRole('status')).toContainText('Others may see this');
  await expect(game(page)).toHaveAttribute('data-scene', 'choose-player');

  await page.getByLabel('Nickname').fill('Samosa King');
  await page.getByLabel('Branch').selectOption('CSE');
  await page.getByText('Artist').click();
  await page.getByRole('button', { name: 'Enter campus' }).click();
  await waitFor(page, 'hub');
  await expect(page.locator('form')).toHaveCount(0);

  await page.goto('./');
  await waitFor(page, 'title');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-nickname', 'Samosa King');
  await expect(game(page)).toHaveAttribute('data-avatar', 'artist');
});

test('a player changes their nickname and Avatar by keyboard', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await press(page, 'p');
  await waitFor(page, 'choose-player');
  await expect(page.getByLabel('Nickname')).toHaveValue('Tester');

  // The Hub uses these letters and the space bar as controls, so check they can be typed.
  await page.getByLabel('Nickname').selectText();
  await page.keyboard.type('wasd cp');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-nickname', 'wasd cp');
  await expect(game(page)).toHaveAttribute('data-avatar', 'artist');

  // Cancelling changes nothing, and the Hub still hears its keys.
  await press(page, 'p');
  await waitFor(page, 'choose-player');
  await page.getByLabel('Nickname').fill('Someone Else');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await waitFor(page, 'hub');
  await expect(game(page)).toHaveAttribute('data-nickname', 'wasd cp');
  await press(page, 'c');
  await waitFor(page, 'collection:cards');
});

for (const { held, width, height } of [
  { held: 'sideways', width: 844, height: 390 },
  { held: 'upright', width: 390, height: 844 },
]) {
  test.describe(`on a phone held ${held}`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width, height } });

    test('a new player chooses who they are by touch', async ({ page }) => {
      await openGameAsNewPlayer(page);
      await tap(page, { x: SCREEN.width / 2, y: 430 });
      await waitFor(page, 'choose-player');

      await page.getByLabel('Nickname').tap();
      await page.keyboard.type('Chai King');
      await page.keyboard.press('Enter'); // the keyboard's Done key
      await expect(page.getByLabel('Nickname')).not.toBeFocused();
      await page.getByText('Athlete').tap();
      await page.getByRole('button', { name: 'Enter campus' }).tap();
      await waitFor(page, 'hub');
      await expect(game(page)).toHaveAttribute('data-nickname', 'Chai King');
      await expect(game(page)).toHaveAttribute('data-avatar', 'athlete');

      await tap(page, { x: SCREEN.width - 60, y: 94 });
      await waitFor(page, 'choose-player');
    });
  });
}
