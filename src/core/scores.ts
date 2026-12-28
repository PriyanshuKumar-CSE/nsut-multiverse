import { DeviceSave, type DeviceStorage } from './device-save';
import { isBranch, nicknameProblem, type Branch } from './player';

// The leaderboard's rules, and the scores saved on this device. No Phaser here.

/** Who a score belongs to. */
interface Scorer {
  readonly nickname: string;
  readonly branch?: Branch;
}

export interface Score extends Scorer {
  readonly aura: number;
}

/** How many scores are kept, and shown. */
export const MOST_SCORES = 50;
/** Nobody gets near this, or this far below zero, by playing. The database has the same limit. */
export const MOST_AURA = 100_000;

/** Best first, with one score for each nickname and branch. */
export function rank(scores: readonly Score[], branch?: Branch): Score[] {
  const sorted = [...scores].sort((a, b) => b.aura - a.aura || a.nickname.localeCompare(b.nickname));
  const isBest = (score: Score, index: number) => sorted.findIndex((other) => isSamePlayer(other, score)) === index;
  return sorted.filter(isBest).filter((score) => branch === undefined || score.branch === branch);
}

export const isSamePlayer = (a: Scorer, b: Scorer): boolean =>
  a.nickname === b.nickname && a.branch === b.branch;

export function isScore(value: unknown): value is Score {
  if (typeof value !== 'object' || value === null) return false;
  const { nickname, branch, aura } = value as Partial<Score>;
  return (
    typeof nickname === 'string' &&
    nicknameProblem(nickname) === undefined &&
    (branch === undefined || isBranch(branch)) &&
    typeof aura === 'number' &&
    Math.abs(aura) <= MOST_AURA
  );
}

const isList = (saved: unknown): saved is unknown[] => Array.isArray(saved);

/** The scores of everyone who has played on this device. */
export class ScoreStore {
  readonly #save: DeviceSave<unknown[]>;

  constructor(storage: DeviceStorage) {
    this.#save = new DeviceSave(storage, 'nsut-multiverse:scores', isList);
  }

  top(branch?: Branch): Score[] {
    return rank((this.#save.read() ?? []).filter(isScore), branch);
  }

  /** This player's best, if they have one. */
  of(player: Scorer): Score | undefined {
    return this.top().find((score) => isSamePlayer(score, player));
  }

  /** Keeps a score if it is this player's best, and returns their best. */
  add(score: Score): Score {
    const scores = rank([...this.top(), score]);
    this.#save.write(scores.slice(0, MOST_SCORES));
    return scores.find((other) => isSamePlayer(other, score)) ?? score;
  }
}
