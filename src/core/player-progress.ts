import { deviceStorage } from './device-save';
import { ProgressStore } from './progress';

/** This player's progress. */
export const playerProgress = new ProgressStore(deviceStorage);
