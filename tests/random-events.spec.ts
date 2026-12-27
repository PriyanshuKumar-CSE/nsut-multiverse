import type { Page } from '@playwright/test';
import { SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { game, openGame, press, tap, waitFor } from './play';

// An idle player loses the sample after 4 seconds of play, and these events start after 2.

async function startSample(page: Page, event: string): Promise<void> {
  await openGame(page, `./?mission=sample&event=${event}`);
  await page.evaluate(() => {
    const shown = document.querySelector<HTMLElement>('#game');
    const times: [event: string, at: number][] = [];
    Object.assign(window, { eventTimes: times });
    new MutationObserver(() => times.push([shown?.dataset.event ?? '', Date.now()])).observe(shown as Node, {
      attributeFilter: ['data-event'],
    });
  });
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  // From here only the test moves the clock, so a slow computer can't skip frames and stretch the times.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000);
  await press(page, 'Enter');
}

/** Checks how much game time passed between two changes of Random Event, give or take a few frames. */
async function expectTimeBetween(page: Page, from: string, to: string, ms: number): Promise<void> {
  const times = await page.evaluate(() => (window as unknown as { eventTimes: [string, number][] }).eventTimes);
  const start = times.findIndex(([event]) => event === from);
  const end = times.find(([event], index) => index > start && event === to);
  const passed = (end?.[1] ?? 0) - (times[start]?.[1] ?? 0);
  expect(Math.abs(passed - ms)).toBeLessThan(250);
}

/** Gives the page a little game time until this is the Random Event on screen. */
async function waitForEvent(page: Page, event: string): Promise<void> {
  for (let waited = 0; waited < 12_000; waited += 100) {
    if ((await game(page).getAttribute('data-event')) === event) return;
    await page.clock.runFor(100);
  }
  await expect(game(page)).toHaveAttribute('data-event', event);
}

/** The question is random, so the answer may be right or wrong, but the Aura must match. */
async function expectQuizAnswered(page: Page): Promise<void> {
  await expect(game(page)).toHaveAttribute('data-event', /^quiz:/);
  const isRight = (await game(page).getAttribute('data-event')) === 'quiz:won';
  await expect(game(page)).toHaveAttribute('data-aura', isRight ? '50' : '-50');
}

test('a raid pauses the Mission, which then carries on where it was', async ({ page }) => {
  await startSample(page, 'raid');
  await waitForEvent(page, 'raid');
  await waitForEvent(page, 'raid:lost');
  await expectTimeBetween(page, 'raid', 'raid:lost', 3000);
  await expect(game(page)).toHaveAttribute('data-aura', '-100');
  await waitForEvent(page, '');
  await page.clock.runFor(1000);
  await expect(game(page)).toHaveAttribute('data-scene', 'mission:sample');

  // Falling asleep costs another 300, and there is no second raid.
  await page.clock.runFor(1500);
  await waitFor(page, 'result');
  await expect(game(page)).toHaveAttribute('data-aura', '-400');
});

test('a raid is escaped by keyboard, and holding the key counts once', async ({ page }) => {
  await startSample(page, 'raid');
  await waitForEvent(page, 'raid');
  await page.keyboard.down('Space');
  for (let repeat = 0; repeat < 6; repeat++) await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.clock.runFor(40);
  await expect(game(page)).toHaveAttribute('data-event', 'raid');
  for (let count = 0; count < 4; count++) await press(page, 'Space');
  await expect(game(page)).toHaveAttribute('data-event', 'raid:won');
  await expect(game(page)).toHaveAttribute('data-aura', '50');
});

test('a quiz is answered by keyboard', async ({ page }) => {
  await startSample(page, 'quiz');
  await waitForEvent(page, 'quiz');
  await page.clock.runFor(500);
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await expectQuizAnswered(page);
});

test('a quiz with no answer is lost', async ({ page }) => {
  await startSample(page, 'quiz');
  await waitForEvent(page, 'quiz');
  await waitForEvent(page, 'quiz:lost');
  await expectTimeBetween(page, 'quiz', 'quiz:lost', 5000);
  await expect(game(page)).toHaveAttribute('data-aura', '-50');
});

test('Potato Mode lasts ten seconds and the Mission keeps going', async ({ page }) => {
  await startSample(page, 'potato');
  await waitForEvent(page, 'potato');
  for (let pinches = 0; pinches < 100; pinches++) {
    if ((await game(page).getAttribute('data-event')) !== 'potato') break;
    await press(page, 'Space', 100);
  }
  await expect(game(page)).toHaveAttribute('data-event', '');
  await expect(game(page)).toHaveAttribute('data-stage', '2');
  await expectTimeBetween(page, 'potato', '', 10_000);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('a raid is escaped by touch', async ({ page }) => {
    await startSample(page, 'raid');
    await waitForEvent(page, 'raid');
    for (let count = 0; count < 5; count++) await tap(page, { x: SCREEN.width / 2, y: 400 });
    await expect(game(page)).toHaveAttribute('data-event', 'raid:won');
  });

  test('a quiz is answered by touch', async ({ page }) => {
    await startSample(page, 'quiz');
    await waitForEvent(page, 'quiz');
    await page.clock.runFor(500);
    await tap(page, { x: SCREEN.width / 2, y: 376 });
    await expectQuizAnswered(page);
  });
});
