import type { Page } from '@playwright/test';
import { expect, test } from './game-test';
import { game, openGame, press, waitFor } from './play';

const REAL_SAVE = JSON.stringify({ aura: 1200, won: ['hostel'], titles: { hostel: ['won'] } });

/** Opens the game for a player who already has progress. */
async function openWithSave(page: Page, address: string): Promise<void> {
  await page.addInitScript((save) => localStorage.setItem('nsut-multiverse:progress', save), REAL_SAVE);
  await openGame(page, address);
}

const allSaved = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));

/** Presses a presenter's key, such as Shift+P. */
async function cue(page: Page, letter: string): Promise<void> {
  await page.keyboard.down('Shift');
  await press(page, letter);
  await page.keyboard.up('Shift');
}

async function startSample(page: Page): Promise<void> {
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  await press(page, 'Enter');
  await page.clock.runFor(200);
  await expect(game(page)).toHaveAttribute('data-scene', 'mission:sample');
}

async function waitForEvent(page: Page, event: string): Promise<void> {
  for (let waited = 0; waited < 12_000; waited += 100) {
    if ((await game(page).getAttribute('data-event')) === event) return;
    await page.clock.runFor(100);
  }
  await expect(game(page)).toHaveAttribute('data-event', event);
}

test('a demo plays one stage, needs no internet and never changes the real save', async ({ page, baseURL }) => {
  const outside: string[] = [];
  await page.route(
    (url) => url.protocol.startsWith('http') && url.origin !== baseURL,
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  await openWithSave(page, './?mission=sample&demo');
  const before = await allSaved(page);
  await startSample(page);
  await expect(game(page)).toHaveAttribute('data-stage', '3');

  for (let turn = 0; turn < 150; turn++) {
    if ((await game(page).getAttribute('data-scene')) === 'result') break;
    await press(page, 'Space', 70);
  }
  await waitFor(page, 'result');
  await expect(game(page)).toHaveAttribute('data-outcome', 'win');
  await expect(game(page)).toHaveAttribute('data-stage', '3');

  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await press(page, 'c');
  await waitFor(page, 'collection:cards');
  expect(await allSaved(page)).toBe(before);
  expect(outside).toEqual([]);
});

test('a demo starts one win short of the Final Portal', async ({ page }) => {
  await openWithSave(page, './?demo');
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  const [won, playable] = ((await game(page).getAttribute('data-attendance')) ?? '').split('/').map(Number);
  test.skip(playable === 0, 'Starts by itself once the first Dimension is playable');
  expect(won).toBe(Math.ceil(Number(playable) * 0.75) - 1);
});

test('Random Events happen on cue in a demo, even in stage 3 and more than once', async ({ page }) => {
  await openWithSave(page, './?mission=sample&demo');
  const before = await allSaved(page);
  await startSample(page);
  const aura = async () => Number(await game(page).getAttribute('data-aura'));

  await cue(page, 'P');
  await expect(game(page)).toHaveAttribute('data-event', 'potato');
  await cue(page, 'R'); // ignored, because one is already happening
  await expect(game(page)).toHaveAttribute('data-event', 'potato');
  await waitFor(page, 'result');

  await press(page, 'Enter');
  await page.clock.runFor(200);
  await cue(page, 'R');
  await waitForEvent(page, 'raid');
  await waitForEvent(page, 'raid:lost');
  const afterRaid = await aura();
  await waitForEvent(page, '');
  await cue(page, 'Q');
  await waitForEvent(page, 'quiz');
  await waitForEvent(page, 'quiz:lost');
  expect(await aura()).toBe(afterRaid - 50);
  expect(await allSaved(page)).toBe(before);
});

test('the cue keys do nothing outside a demo', async ({ page }) => {
  await openGame(page, './?mission=sample&event=none');
  await startSample(page);
  await cue(page, 'P');
  await page.clock.runFor(500);
  await expect(game(page)).toHaveAttribute('data-event', '');
});
