import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths let the same build work on GitHub Pages and on a laptop.
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'] },
});
