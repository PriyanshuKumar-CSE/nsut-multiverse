import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/** Fails any test in which the game reports an error, and shows that error. */
export const test = base.extend<{ gameErrors: void }>({
  gameErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use();
      if (errors.length > 0) throw new Error(`The game reported an error:\n${errors.join('\n')}`);
    },
    { auto: true },
  ],
});
