import { defineConfig } from '@playwright/test';

const url = 'http://localhost:4317';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: url,
    channel: 'chrome',
    // The tests move the clock themselves, so there is no need to wait for the screen.
    launchOptions: { args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] },
  },
  webServer: {
    command: 'npm run preview -- --port 4317 --strictPort',
    url,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
