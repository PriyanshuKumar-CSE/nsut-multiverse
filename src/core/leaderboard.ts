import { currentPlayer } from './current-player';
import { gameStorage, isDemo } from './game-storage';
import { OnlineScores, PROJECT } from './online-scores';
import { playerProgress } from './player-progress';
import { ScoreStore } from './scores';

/** Only real play counts, so demos and copies on a laptop never send a score. */
const canSend = !isDemo && window.location.hostname === 'priyanshukumar-cse.github.io';

export const deviceScores = new ScoreStore(gameStorage);
export const onlineScores = new OnlineScores(PROJECT);

/** Saves the player's Aura if it is their best, here and online. */
export async function saveScore(): Promise<void> {
  const player = currentPlayer.read();
  if (!player) return;
  const { nickname, branch } = player;
  const best = deviceScores.add({ nickname, branch, aura: playerProgress.read().aura });
  if (canSend) await onlineScores.send(best);
}
