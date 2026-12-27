import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BRANCHES, NICKNAME_LENGTH } from './player';
import { MOST_AURA } from './scores';

// Runs database/leaderboard.sql in a real Postgres, as a player with only the publishable key.

const sql = readFileSync(join(import.meta.dirname, '../../database/leaderboard.sql'), 'utf8');
let database: PGlite;

beforeAll(async () => {
  database = new PGlite();
  await database.exec('create role anon; create role authenticated;'); // Supabase already has these
  await database.exec(sql);
  await database.exec(sql); // running it twice by mistake is harmless
  await database.exec('set role anon');
}, 30_000);

beforeEach(async () => {
  await database.exec('reset role; truncate scores; set role anon');
});

const send = (nickname: string | null, branch: string | null, aura: number | string | null) =>
  database.query('select submit_score($1::text, $2::text, $3::int)', [nickname, branch, aura]);
const scores = async () => (await database.query('select * from scores order by aura desc')).rows;

describe('the online leaderboard', () => {
  it('stores only nickname, branch and Aura', async () => {
    await send('Samosa King', 'CSE', 500);
    await send('Chai King', '', -300);
    expect(await scores()).toEqual([
      { nickname: 'Samosa King', branch: 'CSE', aura: 500 },
      { nickname: 'Chai King', branch: '', aura: -300 },
    ]);
  });

  it('keeps the best Aura for each nickname and branch', async () => {
    for (const aura of [500, 1200, 200]) await send('Tester', 'IT', aura);
    await send('Tester', 'ECE', 100);
    expect(await scores()).toMatchObject([{ aura: 1200 }, { aura: 100 }]);
  });

  it.each(BRANCHES)('knows the branch %s', async (branch) => {
    await send('Tester', branch, 0);
    expect(await scores()).toHaveLength(1);
  });

  it('accepts the shortest and longest nicknames', async () => {
    await send('a'.repeat(NICKNAME_LENGTH.shortest), '', 0);
    await send('a'.repeat(NICKNAME_LENGTH.longest), '', 0);
    expect(await scores()).toHaveLength(2);
  });

  it('accepts the most and least Aura the game allows', async () => {
    await send('Highest', '', MOST_AURA);
    await send('Lowest', '', -MOST_AURA);
    expect(await scores()).toHaveLength(2);
  });

  it.each([
    ['a nickname that is too short', 'a'.repeat(NICKNAME_LENGTH.shortest - 1), '', 0],
    ['a nickname that is too long', 'a'.repeat(NICKNAME_LENGTH.longest + 1), '', 0],
    ['code in a nickname', '<b>hi</b>', '', 0],
    ['a nickname on two lines', 'hi\nthere', '', 0],
    ['a nickname of only dots', '...', '', 0],
    ['extra spaces', ' Tester', '', 0],
    ['no nickname', null, '', 0],
    ['an unknown branch', 'Tester', 'Hogwarts', 0],
    ['no branch at all', 'Tester', null, 0],
    ['impossibly high Aura', 'Tester', '', MOST_AURA + 1],
    ['impossibly low Aura', 'Tester', '', -MOST_AURA - 1],
    ['Aura too big for the database', 'Tester', '', '99999999999'],
    ['no Aura', 'Tester', '', null],
  ])('rejects %s', async (_problem, nickname, branch, aura) => {
    await expect(send(nickname, branch, aura)).rejects.toThrow();
    expect(await scores()).toEqual([]);
  });

  it.each([
    "insert into scores values ('Hacker', '', 1)",
    "update scores set aura = 0",
    'delete from scores',
    'truncate scores',
    'drop table scores',
  ])('stops a player running: %s', async (command) => {
    await send('Tester', '', 100);
    await expect(database.exec(command)).rejects.toThrow(/permission denied|must be owner/);
    expect(await scores()).toEqual([{ nickname: 'Tester', branch: '', aura: 100 }]);
  });

  it('has row-level security on', async () => {
    const { rows } = await database.query("select relrowsecurity from pg_class where relname = 'scores'");
    expect(rows).toEqual([{ relrowsecurity: true }]);
  });
});
