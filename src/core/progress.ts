import { DeviceSave, type DeviceStorage } from './device-save';
import type { FinishedMission } from './mission-rules';

// What the player has earned, and how it is saved. No Phaser here.

export const AURA = { firstWin: 500, repeatWin: 100, loss: -300 } as const;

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

/** Keeps progress on the device, or in memory if the device refuses. */
export class ProgressStore {
  readonly #save: DeviceSave<Progress>;

  constructor(storage: DeviceStorage) {
    this.#save = new DeviceSave(storage, 'nsut-multiverse:progress', isProgress);
  }

  read(): Progress {
    return this.#save.read() ?? NEW_PROGRESS;
  }

  /** Replaces everything, for the start of a demo. */
  startFrom(progress: Progress): void {
    this.#save.write(progress);
  }

  record(missionId: string, result: FinishedMission): Reward {
    const earned = reward(this.read(), missionId, result);
    this.#save.write(earned.progress);
    return earned;
  }

  /** Changes Aura outside a Mission's result, and returns the new total. */
  addAura(change: number): number {
    const progress = this.read();
    const aura = progress.aura + change;
    this.#save.write({ ...progress, aura });
    return aura;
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
