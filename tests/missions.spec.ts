import type { Page } from '@playwright/test';
import { MENU_COLUMNS, SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { game, openGame, press, tap, waitFor } from './play';

const RETRY = { x: MENU_COLUMNS.left, y: 460 };
const LEAVE = { x: MENU_COLUMNS.right, y: 460 };
const PLAY = { x: SCREEN.width / 2, y: 430 };
const ANYWHERE = { x: SCREEN.width / 2, y: 300 };
const START = { x: SCREEN.width / 2, y: 400 };

test.beforeEach(async ({ page }) => {
  await openGame(page, './?mission=sample&event=none');
});

async function expectFreshStart(page: Page): Promise<void> {
  await expect(game(page)).toHaveAttribute('data-scene', 'mission:sample');
  await expect(game(page)).toHaveAttribute('data-stage', '1');
}

/** Repeats an action until the Mission ends. */
async function playUntilResult(page: Page, act: () => Promise<void>): Promise<void> {
  await expectFreshStart(page);
  for (let turn = 0; turn < 250; turn++) {
    if ((await game(page).getAttribute('data-scene')) === 'result') break;
    await act();
    await page.clock.runFor(70);
  }
  // Still mashing: this must not skip the result.
  for (let extra = 0; extra < 6; extra++) {
    await act();
    await page.clock.runFor(70);
  }
  await waitFor(page, 'result');
}

async function doNothingUntilResult(page: Page): Promise<void> {
  await expectFreshStart(page);
  await page.clock.runFor(4100);
  await waitFor(page, 'result');
}

test('a Mission can be won, retried, lost and left by keyboard', async ({ page }) => {
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  await press(page, 'Enter');

  await playUntilResult(page, () => press(page, 'Space'));
  await expect(game(page)).toHaveAttribute('data-outcome', 'win');
  await expect(game(page)).toHaveAttribute('data-stage', '3');

  await press(page, 'Enter');
  await doNothingUntilResult(page);
  await expect(game(page)).toHaveAttribute('data-outcome', 'lose');

  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('a Mission can be won, retried, lost and left by touch', async ({ page }) => {
    await tap(page, PLAY);
    await waitFor(page, 'how-to-play');
    await tap(page, START);

    await playUntilResult(page, () => tap(page, ANYWHERE));
    await expect(game(page)).toHaveAttribute('data-outcome', 'win');

    await tap(page, RETRY);
    await doNothingUntilResult(page);
    await expect(game(page)).toHaveAttribute('data-outcome', 'lose');

    await tap(page, LEAVE);
    await waitFor(page, 'hub');
  });
});

test('a Mission restarts cleanly ten times in a row', async ({ page }) => {
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');

  for (let attempt = 0; attempt <= 10; attempt++) {
    await press(page, 'Enter');
    await doNothingUntilResult(page);
    await expect(game(page)).toHaveAttribute('data-outcome', 'lose');
  }

  // Still winnable afterwards, so nothing was left over from earlier attempts.
  await press(page, 'Enter');
  await playUntilResult(page, () => press(page, 'Space'));
  await expect(game(page)).toHaveAttribute('data-outcome', 'win');
});
