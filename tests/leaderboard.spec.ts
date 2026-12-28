import type { Page } from '@playwright/test';
import { PROJECT } from '../src/core/online-scores';
import { SCREEN } from '../src/core/screen';
import { expect, test } from './game-test';
import { openGame, press, tap, waitFor } from './play';

const SAVED = [
  { nickname: 'Tester', aura: 700 },
  { nickname: 'Chai King', branch: 'IT', aura: 900 },
];
const LEADERBOARD_BUTTON = { x: SCREEN.width - 60, y: 154 };

test.beforeEach(async ({ page }) => {
  await page.route('https://*.supabase.co/**', () => undefined); // never answers, and never reaches the real scores
});

/** Opens the leaderboard on a device where two people have played. */
async function openLeaderboard(page: Page, open = () => press(page, 'l')): Promise<void> {
  await page.addInitScript((saved) => localStorage.setItem('nsut-multiverse:scores', saved), JSON.stringify(SAVED));
  await openGame(page);
  await press(page, 'Enter');
  await waitFor(page, 'hub');
  await open();
  await waitFor(page, 'leaderboard');
}

const rows = (page: Page) => page.locator('tbody tr');
const deviceRows = ['1Chai KingIT900', '2Tester (you)-700'];

test('without the internet, the scores on the device are shown at once', async ({ page }) => {
  await openLeaderboard(page);
  await expect(rows(page)).toHaveText(deviceRows);
  await page.clock.runFor(9000);
  await expect(page.getByRole('status')).toContainText('from this device');
  await expect(rows(page)).toHaveText(deviceRows);

  await page.getByLabel('Show').selectOption('IT');
  await expect(rows(page)).toHaveText(['1Chai KingIT900']);
  await page.getByLabel('Show').selectOption('BT');
  await expect(rows(page)).toHaveText(['No scores here yet. This could be you.']);

  await page.getByRole('status').click(); // Escape must still work after a click
  await page.keyboard.press('Escape');
  await waitFor(page, 'hub');
  await expect(page.locator('table')).toHaveCount(0);
});

test('opening the leaderboard under a new nickname adds nothing', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('nsut-multiverse:progress', '{"aura":3000,"won":[],"titles":{}}');
    localStorage.setItem('nsut-multiverse:player', '{"nickname":"Riya","avatar":"coder"}');
  });
  await openLeaderboard(page);
  await expect(rows(page)).toHaveText(['1Chai KingIT900', '2Tester-700']);
});

test('online scores replace the ones on the device, and nothing is sent from a laptop', async ({ page }) => {
  test.skip(!PROJECT.url, 'Starts by itself once the database is connected');
  const sent: string[] = [];
  await page.route(`${PROJECT.url}/**`, (route) => {
    const request = route.request();
    if (request.method() === 'POST') sent.push(request.url());
    const everyone = [
      { nickname: 'Samosa King', branch: 'CSE', aura: 3000 },
      { nickname: 'Tester', branch: '', aura: 700 },
    ];
    const isCse = new URL(request.url()).searchParams.get('branch') === 'eq.CSE';
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: isCse ? everyone.slice(0, 1) : everyone,
    });
  });
  await openLeaderboard(page);
  await expect(rows(page)).toHaveText(['1Samosa KingCSE3000', '2Tester (you)-700']);
  await expect(page.getByRole('status')).toHaveText("Everyone's best Aura.");
  await page.getByLabel('Show').selectOption('CSE');
  await expect(rows(page)).toHaveText(['1Samosa KingCSE3000']);
  expect(sent).toEqual([]);
});

test('finishing a Mission saves the score on the device', async ({ page }) => {
  await openGame(page, './?mission=sample&event=none');
  await press(page, 'Enter');
  await waitFor(page, 'how-to-play');
  await press(page, 'Enter');
  await page.clock.runFor(4100);
  await waitFor(page, 'result');
  const saved = await page.evaluate(() => localStorage.getItem('nsut-multiverse:scores'));
  expect(JSON.parse(saved ?? '')).toEqual([{ nickname: 'Tester', aura: -300 }]);
});

for (const [name, viewport] of [
  ['sideways', { width: 844, height: 390 }],
  ['upright', { width: 390, height: 844 }],
] as const) {
  test.describe(`on a phone held ${name}`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport });

    test('the leaderboard opens and closes by touch', async ({ page }) => {
      await openLeaderboard(page, () => tap(page, LEADERBOARD_BUTTON));
      await expect(rows(page).first()).toBeInViewport();
      const tooWide = await page.locator('.web-page').evaluate((shown) => shown.scrollWidth > shown.clientWidth);
      expect(tooWide).toBe(false);
      await page.getByRole('button', { name: 'Back to campus' }).tap();
      await waitFor(page, 'hub');
    });
  });
}
