import { attendanceOf } from './attendance';
import type { DeviceStorage } from './device-save';
import { DIMENSIONS } from './dimensions';
import type { MissionInfo } from './mission';
import { AURA, NEW_PROGRESS, type Progress } from './progress';
import type { RandomEvent } from './random-events';

// The rules for Demo Mode. The demo itself is in section 6 of the team plan. No Phaser here.

/** Demo Mode is on when the link has ?demo in it. */
export const isDemoLink = (link: string): boolean => new URLSearchParams(link).has('demo');

/**
 * What the player has already won when a demo starts: one win short of the Final Portal.
 * We lose APJ on purpose, so it counts as won in case we win by accident. A judge's win in DoD opens the Final Portal.
 */
export function demoProgress(missions: readonly MissionInfo[]): Progress {
  const ids = DIMENSIONS.map(({ id }) => id).filter((id) => id !== 'apj' && id !== 'dod');
  const won: string[] = [];
  for (const id of ['apj', ...ids]) {
    if (attendanceOf(missions, won).winsLeft <= 1) break;
    if (attendanceOf(missions, [id]).won === 1) won.push(id);
  }
  return { ...NEW_PROGRESS, aura: won.length * AURA.firstWin, won };
}

/** By place on the keyboard, so a Hindi layout works too. */
const CUES: Readonly<Record<string, RandomEvent>> = { KeyQ: 'quiz', KeyP: 'potato', KeyR: 'raid' };

/** The Random Event the presenter asked for with Shift and a letter, if any. */
export function cueFor({
  code,
  shiftKey,
  ctrlKey,
  altKey,
  metaKey,
}: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>): RandomEvent | undefined {
  return shiftKey && !ctrlKey && !altKey && !metaKey ? CUES[code] : undefined;
}

/** Reads the real save, but keeps every change in memory until the page closes. */
export function copyInMemory(real: DeviceStorage): DeviceStorage {
  const changed = new Map<string, string>();
  return {
    getItem: (name) => changed.get(name) ?? real.getItem(name),
    setItem: (name, text) => void changed.set(name, text),
  };
}
