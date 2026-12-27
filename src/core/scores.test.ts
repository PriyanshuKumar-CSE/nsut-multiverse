import { afterEach, describe, expect, it, vi } from 'vitest';
import { OnlineScores, PROJECT } from './online-scores';
import { ScoreStore, rank, type Score } from './scores';

const cse: Score = { nickname: 'Samosa King', branch: 'CSE', aura: 500 };
const chaiKing: Score = { nickname: 'Chai King', branch: 'IT', aura: 900 };
const shy: Score = { nickname: 'Shy', aura: -300 };

describe('scores in order', () => {
  it('puts the most Aura first, then goes by nickname', () => {
    const tied: Score = { nickname: 'Amit', aura: 500 };
    expect(rank([shy, cse, chaiKing, tied])).toEqual([chaiKing, tied, cse, shy]);
  });

  it('keeps the best Aura for each nickname and branch', () => {
    const other: Score = { ...cse, branch: 'ECE' };
    expect(rank([cse, { ...cse, aura: 700 }, { ...cse, aura: 100 }, other])).toEqual([{ ...cse, aura: 700 }, other]);
  });

  it('can show one branch', () => {
    expect(rank([cse, chaiKing, shy], 'IT')).toEqual([chaiKing]);
    expect(rank([cse, chaiKing, shy], 'BT')).toEqual([]);
  });
});

describe('scores on the device', () => {
  const fakeStorage = (saved: string | null = null) => ({
    saved,
    getItem() {
      return this.saved;
    },
    setItem(_name: string, text: string) {
      this.saved = text;
    },
  });

  it('are still there next time, and give the best so far', () => {
    const storage = fakeStorage();
    expect(new ScoreStore(storage).add(cse)).toEqual(cse);
    expect(new ScoreStore(storage).add({ ...cse, aura: 200 })).toEqual(cse);
    new ScoreStore(storage).add(shy);
    expect(new ScoreStore(storage).top()).toEqual([cse, shy]);
    expect(new ScoreStore(storage).top('CSE')).toEqual([cse]);
  });

  it.each(['[{"nickname":"Sam"', '7', '[{"nickname":"Sam"}]', '[{"nickname":"Sam","aura":"lots"}]'])(
    'start fresh when the save is damaged: %s',
    (saved) => {
      expect(new ScoreStore(fakeStorage(saved)).top()).toEqual([]);
    },
  );

  it('leave out only the entries that are damaged or no longer allowed', () => {
    const saved = [{ nickname: 'fuck', aura: 9 }, cse, { nickname: 'Sam', aura: 1e9 }, shy];
    expect(new ScoreStore(fakeStorage(JSON.stringify(saved))).top()).toEqual([cse, shy]);
  });

  it('can be found for one player', () => {
    const store = new ScoreStore(fakeStorage());
    store.add(cse);
    expect(store.of({ nickname: 'Samosa King', branch: 'CSE' })).toEqual(cse);
    expect(store.of({ nickname: 'Samosa King' })).toBeUndefined();
  });

  it('never fill up the device', () => {
    const store = new ScoreStore(fakeStorage());
    for (let count = 0; count < 80; count++) store.add({ nickname: `Player ${count}`, aura: count });
    expect(store.top()).toHaveLength(50);
    expect(store.top()[0]?.aura).toBe(79);
  });
});

describe('scores online', () => {
  const project = { url: 'https://example.supabase.co', key: 'sb_publishable_test' };
  const answer = (body: unknown, status = 200) => vi.fn(async (_url: string, _options?: RequestInit) => Response.json(body, { status }));

  afterEach(() => {
    vi.useRealTimers();
  });

  it('are read best first, for everyone or one branch', async () => {
    const ask = answer([
      { nickname: 'Samosa King', branch: 'CSE', aura: 500 },
      { nickname: 'Shy', branch: '', aura: -300 },
    ]);
    const online = new OnlineScores(project, ask);
    expect(await online.top()).toEqual([cse, { ...shy, branch: undefined }]);
    await online.top('CSE');

    const [everyone, oneBranch] = ask.mock.calls.map(([url]) => new URL(url));
    expect(everyone?.pathname).toBe('/rest/v1/scores');
    expect(everyone?.searchParams.get('order')).toBe('aura.desc,nickname.asc');
    expect(everyone?.searchParams.has('branch')).toBe(false);
    expect(oneBranch?.searchParams.get('branch')).toBe('eq.CSE');
    expect(ask.mock.calls[0]?.[1]?.headers).toMatchObject({ apikey: 'sb_publishable_test' });
  });

  it('send only the nickname, branch and Aura', async () => {
    const ask = vi.fn(async (_url: string, _options?: RequestInit) => new Response(null, { status: 204 }));
    await new OnlineScores(project, ask).send({ ...shy, avatar: 'coder' } as Score);
    const [url, options] = ask.mock.calls[0]!;
    expect(url).toBe('https://example.supabase.co/rest/v1/rpc/submit_score');
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual({ new_nickname: 'Shy', new_branch: '', new_aura: -300 });
  });

  it('leave out anything rude, broken or made up', async () => {
    const rows = [
      { nickname: 'fuck', branch: '', aura: 9 },
      { nickname: '<b>hi</b>', branch: '', aura: 9 },
      { nickname: 'Sam', branch: 'Hogwarts', aura: 9 },
      { nickname: 'Sam', branch: '', aura: null },
      null,
      { nickname: 'Shy', branch: '', aura: -300 },
    ];
    expect(await new OnlineScores(project, answer(rows)).top()).toEqual([{ ...shy, branch: undefined }]);
  });

  it.each([
    ['there is no internet', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))],
    ['the database is paused', answer({ message: 'Project paused' }, 540)],
    ['the answer is a web page', vi.fn(async () => new Response('<html>'))],
    ['the answer is not a list', answer({ hello: 1 })],
  ])('are missing, without an error, when %s', async (_problem, ask) => {
    const online = new OnlineScores(project, ask);
    expect(await online.top()).toBeUndefined();
    await expect(online.send(cse)).resolves.toBeUndefined();
  });

  it('are given up on after four seconds without an answer', async () => {
    vi.useFakeTimers();
    const never = vi.fn(
      (_url: string, options?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    let scores: unknown = 'waiting';
    void new OnlineScores(project, never).top().then((result) => (scores = result));
    await vi.advanceTimersByTimeAsync(3900);
    expect(scores).toBe('waiting');
    await vi.advanceTimersByTimeAsync(200);
    expect(scores).toBeUndefined();
  });

  it('use only the publishable key', () => {
    // A secret or service_role key would let anyone delete every score.
    expect(PROJECT.key).toMatch(/^(sb_publishable_[\w-]+)?$/);
    expect(PROJECT.url).toMatch(/^(https:\/\/\w+\.supabase\.co)?$/);
    expect(Boolean(PROJECT.key)).toBe(Boolean(PROJECT.url));
  });

  it('are never asked for until the database is set up', async () => {
    const ask = answer([]);
    const online = new OnlineScores({ url: '', key: '' }, ask);
    expect(await online.top()).toBeUndefined();
    await online.send(cse);
    expect(ask).not.toHaveBeenCalled();
  });
});
