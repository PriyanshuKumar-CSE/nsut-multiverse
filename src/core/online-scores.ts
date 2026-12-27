import type { Branch } from './player';
import { MOST_SCORES, isScore, type Score } from './scores';

// Talks to the online leaderboard, which database/leaderboard.sql sets up. No Phaser here.

export interface Project {
  /** Such as https://abcdefgh.supabase.co, or empty before the database is set up. */
  readonly url: string;
  /** The publishable key. It is safe to share. The secret key must never be in this repo. */
  readonly key: string;
}

/** Copied from Supabase, as docs/LEADERBOARD.md explains. Until both are filled in, players see scores from their device. */
export const PROJECT: Project = { url: '', key: '' };

const PATIENCE_MS = 4000;

type Ask = (url: string, options?: RequestInit) => Promise<Response>;

/** Never throws and never waits long, because the game must work without it. */
export class OnlineScores {
  constructor(
    private readonly project: Project,
    private readonly ask: Ask = (url, options) => fetch(url, options),
  ) {}

  /** The best scores, or nothing if they can't be reached. */
  async top(branch?: Branch): Promise<Score[] | undefined> {
    const query = new URLSearchParams({
      select: 'nickname,branch,aura',
      order: 'aura.desc,nickname.asc',
      limit: String(MOST_SCORES),
    });
    if (branch) query.set('branch', `eq.${branch}`);

    const rows = await this.#request(`scores?${query}`, {}, (response): Promise<unknown> => response.json());
    if (!Array.isArray(rows)) return undefined;
    return rows.map((row) => ({ ...row, branch: row?.branch || undefined })).filter(isScore);
  }

  async send({ nickname, branch, aura }: Score): Promise<void> {
    const body = JSON.stringify({ new_nickname: nickname, new_branch: branch ?? '', new_aura: aura });
    await this.#request('rpc/submit_score', { method: 'POST', body }, async () => undefined);
  }

  async #request<T>(path: string, options: RequestInit, read: (response: Response) => Promise<T>): Promise<T | undefined> {
    const { url, key } = this.project;
    if (!url || !key) return undefined;
    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), PATIENCE_MS);
    try {
      const headers = { apikey: key, 'Content-Type': 'application/json' };
      const response = await this.ask(`${url}/rest/v1/${path}`, { ...options, headers, signal: giveUp.signal });
      return response.ok ? await read(response) : undefined;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }
}
