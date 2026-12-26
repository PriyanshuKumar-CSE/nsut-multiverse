import { SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { drag, game, openGame, press, tap, waitFor } from './play';

test('the player walks to a Portal by keyboard and comes back beside it', async ({ page }) => {
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');

  await press(page, 'ArrowLeft', 2600);
  await waitFor(page, 'under-construction:apj');
  await press(page, 'Enter');
  await waitFor(page, 'hub');

  // Standing just below the same Portal, so a short walk up goes back in.
  await press(page, 'w', 400);
  await waitFor(page, 'under-construction:apj');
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
    await waitFor(page, 'under-construction:tnp');
    await tap(page, { x: SCREEN.width / 2, y: 420 });
    await waitFor(page, 'hub');
  });
});
