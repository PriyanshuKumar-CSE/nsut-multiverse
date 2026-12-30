import type { Page } from '@playwright/test';
import type { Player } from '../src/core/player';
import { SCREEN } from '../src/core/screen';
import { expect } from './game-test';

export type Spot = { x: number; y: number };

export const game = (page: Page) => page.locator('#game');

const PLAYER: Player = { nickname: 'Tester', avatar: 'coder' };

/** Opens the game as someone who has already chosen a nickname and Avatar. */
export async function openGame(page: Page, address = './'): Promise<void> {
  await page.addInitScript(([name, player]) => {
    if (!localStorage.getItem(name)) localStorage.setItem(name, player);
  }, ['nsut-multiverse:player', JSON.stringify(PLAYER)] as const);
  await openGameAsNewPlayer(page, address);
}

/** Opens the game with a clock the test moves itself, so minutes of play take moments. */
export async function openGameAsNewPlayer(page: Page, address = './'): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000); // or it would also move by itself, and slow computers would get different results
  await page.goto(address);
  await waitFor(page, 'title');
}

/** Gives the page a little game time until this is the scene on screen. */
export async function waitFor(page: Page, scene: string | RegExp): Promise<void> {
  const isShown = (shown: string | null) => (typeof scene === 'string' ? shown === scene : scene.test(shown ?? ''));
  const giveUp = Date.now() + 15_000;
  while (!isShown(await game(page).getAttribute('data-scene')) && Date.now() < giveUp) await page.clock.runFor(100);
  await expect(game(page)).toHaveAttribute('data-scene', scene);
  await page.clock.runFor(500); // menus wait for a quiet moment
}

/** Gives the page a little game time until this is the Random Event on screen. */
export async function waitForEvent(page: Page, event: string): Promise<void> {
  for (let waited = 0; waited < 12_000; waited += 100) {
    if ((await game(page).getAttribute('data-event')) === event) return;
    await page.clock.runFor(100);
  }
  await expect(game(page)).toHaveAttribute('data-event', event);
}

/** Holds a key down for some game time. */
export async function press(page: Page, key: string, ms = 40): Promise<void> {
  await page.keyboard.down(key);
  await page.clock.runFor(ms);
  await page.keyboard.up(key);
  await page.clock.runFor(40);
}

/** Turns a spot in the game into a spot on the page. */
async function onPage(page: Page, spot: Spot): Promise<Spot> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('The game canvas is not visible');
  const scale = box.width / SCREEN.width;
  return { x: box.x + spot.x * scale, y: box.y + spot.y * scale };
}

export async function tap(page: Page, spot: Spot): Promise<void> {
  const { x, y } = await onPage(page, spot);
  await page.touchscreen.tap(x, y);
  await page.clock.runFor(80);
}

/** Drags one finger and keeps it there for some game time. */
export async function drag(page: Page, from: Spot, to: Spot, ms: number): Promise<void> {
  const touch = await page.context().newCDPSession(page);
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', spot?: Spot) => {
    const touchPoints = spot ? [await onPage(page, spot)] : [];
    await touch.send('Input.dispatchTouchEvent', { type, touchPoints });
    await page.clock.runFor(40);
  };
  await send('touchStart', from);
  await send('touchMove', to);
  await page.clock.runFor(ms);
  await send('touchEnd');
}
