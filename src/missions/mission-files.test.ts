import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DIMENSIONS } from '../core/dimensions';

const folders = readdirSync(import.meta.dirname, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

it.each(folders)('%s is a folder name from the team plan', (folder) => {
  expect(['sample', ...DIMENSIONS.map(({ id }) => id)]).toContain(folder);
});

// A Mission still being started may have only logic.ts and its tests.
it.each(folders)('%s has the files every Mission needs', (folder) => {
  const has = (file: string) => existsSync(join(import.meta.dirname, folder, file));
  const needed = has('index.ts')
    ? ['index.ts', 'scene.ts', 'logic.ts', 'logic.test.ts']
    : ['logic.ts', 'logic.test.ts'];
  expect(needed.filter((file) => !has(file)), `Missing from src/missions/${folder}`).toEqual([]);
});

it.each(folders)('%s has all the art and sound it uses', (folder) => {
  const code = readdirSync(join(import.meta.dirname, folder))
    .filter((file) => file.endsWith('.ts'))
    .map((file) => readFileSync(join(import.meta.dirname, folder, file), 'utf8'))
    .join('\n');
  const used = [...code.matchAll(/['"`](\/?assets\/[^'"`$]+\.\w+)['"`]/g)].map((match) => match[1]!);

  expect(used.filter((path) => path.startsWith('/')), 'Remove the "/" at the start of').toEqual([]);
  expect(
    used.filter((path) => !existsSync(join(import.meta.dirname, '../../public', path))),
    'Missing from the public folder',
  ).toEqual([]);
});
