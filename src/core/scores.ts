import { DeviceSave, type DeviceStorage } from './device-save';
import { isBranch, nicknameProblem, type Branch } from './player';

// The leaderboard's rules, and the scores saved on this device. No Phaser here.

export interface Score {
  readonly nickname: string;
  readonly branch?: Branch;
  /** The best this player has had. */
  readonly aura: number;
}

/** How many scores are kept, and shown. */
export const MOST_SCORES = 50;

/** Best first, with one score for each nickname and branch. */
export function rank(scores: readonly Score[], branch?: Branch): Score[] {
  const sorted = [...scores].sort((a, b) => b.aura - a.aura || a.nickname.localeCompare(b.nickname));
  const isBest = (score: Score, index: number) => sorted.findIndex((other) => isSamePlayer(other, score)) === index;
  return sorted.filter(isBest).filter((score) => branch === undefined || score.branch === branch);
}

export const isSamePlayer = (a: Omit<Score, 'aura'>, b: Omit<Score, 'aura'>): boolean =>
  a.nickname === b.nickname && a.branch === b.branch;

export function isScore(value: unknown): value is Score {
  if (typeof value !== 'object' || value === null) return false;
  const { nickname, branch, aura } = value as Partial<Score>;
  return (
    typeof nickname === 'string' &&
    nicknameProblem(nickname) === undefined &&
    (branch === undefined || isBranch(branch)) &&
    Number.isFinite(aura)
  );
}

const isScoreList = (saved: unknown): saved is Score[] => Array.isArray(saved) && saved.every(isScore);

/** The scores of everyone who has played on this device. */
export class ScoreStore {
  readonly #save: DeviceSave<Score[]>;

  constructor(storage: DeviceStorage) {
    this.#save = new DeviceSave(storage, 'nsut-multiverse:scores', isScoreList);
  }

  top(branch?: Branch): Score[] {
    return rank(this.#save.read() ?? [], branch);
  }

  /** Keeps a score if it is this player's best, and returns their best. */
  add(score: Score): Score {
    const scores = rank([...this.top(), score]);
    this.#save.write(scores.slice(0, MOST_SCORES));
    return scores.find((other) => isSamePlayer(other, score)) ?? score;
  }
}
