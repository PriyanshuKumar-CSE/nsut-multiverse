import { gameStorage } from './game-storage';
import { ProgressStore } from './progress';

/** This player's progress. */
export const playerProgress = new ProgressStore(gameStorage);
