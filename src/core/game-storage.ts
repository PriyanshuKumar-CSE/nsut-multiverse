import { copyInMemory, isDemoLink } from './demo';
import { deviceStorage } from './device-save';

export const isDemo = isDemoLink(window.location.search);

/** Where this game saves. Demo Mode only ever gets a copy, so it can't change the real save. */
export const gameStorage = isDemo ? copyInMemory(deviceStorage) : deviceStorage;
