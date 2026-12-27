import { gameStorage } from './game-storage';
import { PlayerStore } from './player';

/** Whoever is playing on this device. */
export const currentPlayer = new PlayerStore(gameStorage);
