import type { Page } from '@playwright/test';
import { MENU_COLUMNS, SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';

const RETRY = { x: MENU_COLUMNS.left, y: 440 };
const LEAVE = { x: MENU_COLUMNS.right, y: 440 };
const CENTRE = { x: SCREEN.width / 2, y: 430 };
const FIRST_MISSION = { x: MENU_COLUMNS.left, y: 150 };

test.beforeEach(async ({ page }) => {
  // The test moves the clock itself, so a whole Mission takes moments.
  await page.clock.install();
  await page.goto('./');
  await waitFor(page, 'title');
});

const game = (page: Page) => page.locator('#game');

async function waitFor(page: Page, scene: string): Promise<void> {
  await expect(async () => {
    await page.clock.runFor(100);
    await expect(game(page)).toHaveAttribute('data-scene', scene, { timeout: 100 });
  }).toPass({ timeout: 8000 });
  await page.clock.runFor(500); // menus ignore input for a moment
}

async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.down(key);
  await page.clock.runFor(40);
  await page.keyboard.up(key);
  await page.clock.runFor(40);
}

async function tap(page: Page, spot: { x: number; y: number }): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('The game canvas is not visible');
  const scale = box.width / SCREEN.width;
  await page.touchscreen.tap(box.x + spot.x * scale, box.y + spot.y * scale);
  await page.clock.runFor(80);
}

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
  await waitFor(page, 'mission-list');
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
  await waitFor(page, 'mission-list');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('a Mission can be won, retried, lost and left by touch', async ({ page }) => {
    await tap(page, CENTRE);
    await waitFor(page, 'mission-list');
    await tap(page, FIRST_MISSION);
    await waitFor(page, 'how-to-play');
    await tap(page, CENTRE);

    await playUntilResult(page, () => tap(page, CENTRE));
    await expect(game(page)).toHaveAttribute('data-outcome', 'win');

    await tap(page, RETRY);
    await doNothingUntilResult(page);
    await expect(game(page)).toHaveAttribute('data-outcome', 'lose');

    await tap(page, LEAVE);
    await waitFor(page, 'mission-list');
  });
});

test('a Mission restarts cleanly ten times in a row', async ({ page }) => {
  await press(page, 'Enter');
  await waitFor(page, 'mission-list');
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
