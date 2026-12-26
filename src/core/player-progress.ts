import { ProgressStore } from './progress';

/** This player's progress. Reading localStorage can itself fail, so it is only touched when used. */
export const playerProgress = new ProgressStore({
  getItem: (name) => window.localStorage.getItem(name),
  setItem: (name, text) => window.localStorage.setItem(name, text),
});
