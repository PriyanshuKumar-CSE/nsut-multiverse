import { DeviceSave, type DeviceStorage } from './device-save';
import { isOffensive } from './offensive-words';

// Who the player is. No Phaser here.

/** Avatars only change how the player looks. */
export const AVATARS = [
  { id: 'night-owl', name: 'Night Owl' },
  { id: 'procrastinator', name: 'Procrastinator' },
  { id: 'coder', name: 'Coder' },
  { id: 'artist', name: 'Artist' },
  { id: 'athlete', name: 'Athlete' },
  { id: 'social-butterfly', name: 'Social Butterfly' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

/** For anyone who hasn't chosen yet, such as a Mission owner using a ?mission= link. */
export const DEFAULT_AVATAR: AvatarId = 'night-owl';

export const BRANCHES = [
  'CSE',
  'CSAI',
  'CSDS',
  'CSDA',
  'CIOT',
  'IT',
  'ITNS',
  'MAC',
  'ECE',
  'ECAM',
  'EVDT',
  'EE',
  'ICE',
  'ME',
  'MEEV',
  'CE',
  'GI',
  'BT',
  'Other',
] as const;

export type Branch = (typeof BRANCHES)[number];

export interface Player {
  readonly nickname: string;
  readonly avatar: AvatarId;
  readonly branch?: Branch;
}

export const NICKNAME_LENGTH = { shortest: 2, longest: 14 } as const;

export function tidyNickname(typed: string): string {
  return typed.trim().replace(/\s+/g, ' ');
}

/** Says what is wrong with a tidied nickname, or nothing if it is fine. */
export function nicknameProblem(nickname: string): string | undefined {
  const { shortest, longest } = NICKNAME_LENGTH;
  if (nickname.length < shortest || nickname.length > longest) {
    return `Use ${shortest} to ${longest} letters.`;
  }
  if (!/^[a-z0-9 ._-]+$/i.test(nickname) || !/[a-z0-9]/i.test(nickname) || nickname !== tidyNickname(nickname)) {
    return 'Use only English letters, numbers, spaces and . _ -';
  }
  if (isOffensive(nickname)) return 'Keep it clean. Pick another nickname.';
  return undefined;
}

export const isAvatarId = (value: unknown): value is AvatarId => AVATARS.some(({ id }) => id === value);
export const isBranch = (value: unknown): value is Branch => BRANCHES.some((branch) => branch === value);

/** Remembers the player on this device. */
export class PlayerStore {
  readonly #save: DeviceSave<Player>;

  constructor(storage: DeviceStorage) {
    this.#save = new DeviceSave(storage, 'nsut-multiverse:player', isPlayer);
  }

  /** Gives nothing until the player has chosen. */
  read(): Player | undefined {
    return this.#save.read();
  }

  save(player: Player): void {
    this.#save.write(player);
  }
}

function isPlayer(saved: unknown): saved is Player {
  if (typeof saved !== 'object' || saved === null) return false;
  const { nickname, avatar, branch } = saved as Partial<Player>;
  return (
    typeof nickname === 'string' &&
    nicknameProblem(nickname) === undefined &&
    isAvatarId(avatar) &&
    (branch === undefined || isBranch(branch))
  );
}
