import type { FinishedMission } from './mission-rules';

// What the player has earned, and how it is saved. No Phaser here.

const AURA = { firstWin: 500, repeatWin: 100, loss: -300 } as const;

export interface Progress {
  readonly aura: number;
  /** Missions won at least once. Each one unlocks its Character Card. */
  readonly won: readonly string[];
  /** The ids of the Titles unlocked in each Mission. */
  readonly titles: Readonly<Record<string, readonly string[]>>;
}

export const NEW_PROGRESS: Progress = { aura: 0, won: [], titles: {} };

export interface Reward {
  /** Everything earned so far, including this. */
  readonly progress: Progress;
  readonly auraChange: number;
  readonly isNewCard: boolean;
  readonly isNewTitle: boolean;
}

/** Works out what a finished Mission earns. */
export function reward(before: Progress, missionId: string, result: FinishedMission): Reward {
  const won = result.outcome === 'win';
  const isNewCard = won && !before.won.includes(missionId);
  const auraChange = !won ? AURA.loss : isNewCard ? AURA.firstWin : AURA.repeatWin;

  const { titleId } = result;
  const known = before.titles[missionId] ?? [];
  const isNewTitle = titleId !== undefined && !known.includes(titleId);

  return {
    auraChange,
    isNewCard,
    isNewTitle,
    progress: {
      aura: before.aura + auraChange,
      won: isNewCard ? [...before.won, missionId] : before.won,
      titles: isNewTitle ? { ...before.titles, [missionId]: [...known, titleId] } : before.titles,
    },
  };
}

/** Shows an amount of Aura, such as 500 or −300. */
export function formatAura(aura: number): string {
  return aura < 0 ? `−${-aura}` : String(aura);
}

/** Shows a change of Aura, such as +500 or −300. */
export function formatAuraChange(change: number): string {
  return change > 0 ? `+${change}` : formatAura(change);
}

const SAVE_NAME = 'nsut-multiverse:progress';

type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Keeps progress on the device, or in memory if the device refuses. */
export class ProgressStore {
  /** Progress the device has refused to save. */
  #unsaved?: Progress;

  constructor(private readonly storage: DeviceStorage) {}

  read(): Progress {
    if (this.#unsaved) return this.#unsaved;
    try {
      return parseProgress(this.storage.getItem(SAVE_NAME));
    } catch {
      return NEW_PROGRESS;
    }
  }

  record(missionId: string, result: FinishedMission): Reward {
    const earned = reward(this.read(), missionId, result);
    try {
      this.storage.setItem(SAVE_NAME, JSON.stringify(earned.progress));
      this.#unsaved = undefined;
    } catch {
      this.#unsaved = earned.progress;
    }
    return earned;
  }
}

function parseProgress(text: string | null): Progress {
  if (text === null) return NEW_PROGRESS;
  try {
    const saved: unknown = JSON.parse(text);
    return isProgress(saved) ? saved : NEW_PROGRESS;
  } catch {
    return NEW_PROGRESS;
  }
}

function isProgress(saved: unknown): saved is Progress {
  if (typeof saved !== 'object' || saved === null) return false;
  const { aura, won, titles } = saved as Partial<Progress>;
  return (
    Number.isFinite(aura) &&
    isTextList(won) &&
    typeof titles === 'object' &&
    titles !== null &&
    !Array.isArray(titles) &&
    Object.values(titles).every(isTextList)
  );
}

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
