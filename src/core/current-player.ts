import { deviceStorage } from './device-save';
import { PlayerStore } from './player';

/** Whoever is playing on this device. */
export const currentPlayer = new PlayerStore(deviceStorage);
