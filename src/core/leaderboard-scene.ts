import Phaser from 'phaser';
import { currentPlayer } from './current-player';
import { deviceScores, onlineScores, saveScore } from './leaderboard';
import { BRANCHES, isBranch } from './player';
import { formatAura } from './progress';
import { isSamePlayer, rank, type Score } from './scores';
import { showing } from './showing';
import { find, openWebPage } from './web-page';

interface LeaderboardData {
  /** Where the player was standing in the Hub. */
  at: { x: number; y: number };
}

const NOTES = {
  looking: "Looking for everyone's scores...",
  online: "Everyone's best Aura.",
  device: "Can't reach the online scores. These are from this device.",
} as const;

/** Everyone's best Aura, or this device's if the online scores can't be reached. */
export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super('leaderboard');
  }

  create({ at }: LeaderboardData): void {
    const page = openWebPage(
      this,
      `<h1>LEADERBOARD</h1>
      <div class="fields">
        <label>Show
          <select>
            <option value="">Everyone</option>
            ${BRANCHES.map((branch) => `<option>${branch}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="buttons"><button type="button">Back to campus</button></div>
      <p class="note" role="status"></p>
      <table class="scores">
        <thead><tr><th>#</th><th>Nickname</th><th>Branch</th><th>Best Aura</th></tr></thead>
        <tbody></tbody>
      </table>`,
    );
    const select = find(page, 'select', HTMLSelectElement);
    const note = find(page, '.note', HTMLElement);
    const rows = find(page, 'tbody', HTMLTableSectionElement);

    const saved = saveScore();
    /** Online scores already seen, to show while asking for a branch. */
    let seen: Score[] | undefined;
    let latestAsk = 0;

    const show = async () => {
      const branch = isBranch(select.value) ? select.value : undefined;
      const ask = (latestAsk += 1);
      note.textContent = NOTES.looking;
      showScores(rows, seen ? rank(seen, branch) : deviceScores.top(branch));

      await saved;
      const online = await onlineScores.top(branch);
      if (ask !== latestAsk) return; // another branch was chosen, or the player left
      note.textContent = online ? NOTES.online : NOTES.device;
      seen = online && rank([...(seen ?? []), ...online]);
      showScores(rows, online ?? deviceScores.top(branch));
    };
    select.addEventListener('change', () => void show());
    this.events.once('shutdown', () => (latestAsk += 1));
    void show();

    const leave = () => this.scene.start('hub', { at });
    find(page, 'button', HTMLButtonElement).addEventListener('click', leave);
    page.addEventListener('keydown', ({ key }) => {
      if (key === 'Escape') leave();
    });
    if (!this.sys.game.device.input.touch) select.focus();
    showing(this, { scene: 'leaderboard' });
  }
}

/** Nicknames from the internet are only ever added as plain text. */
function showScores(rows: HTMLTableSectionElement, scores: readonly Score[]): void {
  const player = currentPlayer.read();
  rows.replaceChildren();
  scores.forEach((score, index) => {
    const row = rows.insertRow();
    const isYou = player !== undefined && isSamePlayer(player, score);
    row.classList.toggle('you', isYou);
    const name = isYou ? `${score.nickname} (you)` : score.nickname;
    for (const text of [String(index + 1), name, score.branch ?? '-', formatAura(score.aura)]) {
      row.insertCell().textContent = text;
    }
  });
  if (scores.length > 0) return;
  const cell = rows.insertRow().insertCell();
  cell.colSpan = 4;
  cell.textContent = 'No scores here yet. This could be you.';
}
