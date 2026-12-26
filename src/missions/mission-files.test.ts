import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const folders = readdirSync(import.meta.dirname, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

// A Mission still being started may have only logic.ts and its tests.
it.each(folders)('%s has the files every Mission needs', (folder) => {
  const has = (file: string) => existsSync(join(import.meta.dirname, folder, file));
  const needed = has('index.ts')
    ? ['index.ts', 'scene.ts', 'logic.ts', 'logic.test.ts']
    : ['logic.ts', 'logic.test.ts'];
  expect(needed.filter((file) => !has(file)), `Missing from src/missions/${folder}`).toEqual([]);
});
