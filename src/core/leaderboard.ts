import { currentPlayer } from './current-player';
import { gameStorage, isDemo } from './game-storage';
import { OnlineScores, PROJECT } from './online-scores';
import { playerProgress } from './player-progress';
import { ScoreStore } from './scores';

/** Demos and copies on a laptop never send a score. */
const canSend = !isDemo && window.location.hostname === 'priyanshukumar-cse.github.io';

export const deviceScores = new ScoreStore(gameStorage);
export const onlineScores = new OnlineScores(PROJECT);

/** Saves the player's Aura if it is their best, here and online. Call it only when they have earned some. */
export function saveScore(): void {
  const player = currentPlayer.read();
  if (!player) return;
  const { nickname, branch } = player;
  deviceScores.add({ nickname, branch, aura: playerProgress.read().aura });
  sendScore();
}

/** Sends the player's best again, in case there was no internet when they earned it. */
export function sendScore(): void {
  const player = currentPlayer.read();
  const best = player && deviceScores.of(player);
  if (best && canSend) void onlineScores.send(best); // nothing waits for the internet
}
