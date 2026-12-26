import { expect, test } from '@playwright/test';
import { SCREEN } from '../src/core/screen';

const screens = [
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'phone held sideways', width: 844, height: 390 },
  { name: 'phone held upright', width: 390, height: 844 },
];

for (const { name, width, height } of screens) {
  test(`the built game starts and fits on a ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'title');

    const box = await page.locator('#game canvas').boundingBox();
    if (!box) throw new Error('The game canvas is not visible');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(box.width / box.height).toBeCloseTo(SCREEN.width / SCREEN.height, 1);
    expect(errors).toEqual([]);
  });
}
