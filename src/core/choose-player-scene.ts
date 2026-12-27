import Phaser from 'phaser';
import { avatarPicture } from './avatar-art';
import './choose-player.css';
import { currentPlayer } from './current-player';
import { AVATARS, BRANCHES, DEFAULT_AVATAR, NICKNAME_LENGTH, isAvatarId, isBranch, nicknameProblem, tidyNickname } from './player';
import { showing } from './showing';

interface ChoosePlayerData {
  /** Where the player was standing in the Hub, if they came to change something. */
  at?: { x: number; y: number };
}

/** Choosing a nickname, Avatar and branch. It is a web form because phones only open their keyboard for one. */
export class ChoosePlayerScene extends Phaser.Scene {
  constructor() {
    super('choose-player');
  }

  create({ at }: ChoosePlayerData): void {
    const page = document.createElement('div');
    page.className = 'choose-player';
    page.innerHTML = this.formHtml(at !== undefined);
    document.body.append(page);

    const form = find(page, 'form', HTMLFormElement);
    const nickname = find(page, '[name=nickname]', HTMLInputElement);
    const branch = find(page, '[name=branch]', HTMLSelectElement);
    const note = find(page, '.note', HTMLElement);

    const player = currentPlayer.read();
    nickname.value = player?.nickname ?? '';
    branch.value = player?.branch ?? '';
    find(page, `[value=${player?.avatar ?? DEFAULT_AVATAR}]`, HTMLInputElement).checked = true;

    const hint = note.textContent;
    nickname.addEventListener('input', () => {
      note.textContent = hint;
      note.classList.remove('problem');
      nickname.ariaInvalid = null;
    });

    const isTouch = this.sys.game.device.input.touch;
    // A phone's Done key should only close its keyboard, or it would skip choosing an Avatar.
    nickname.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !isTouch) return;
      event.preventDefault();
      nickname.blur();
    });

    const goToHub = () => this.scene.start('hub', { at });
    page.querySelector('[type=button]')?.addEventListener('click', goToHub);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const chosen = tidyNickname(nickname.value);
      const problem = nicknameProblem(chosen);
      if (problem) {
        note.textContent = problem;
        note.classList.add('problem');
        nickname.ariaInvalid = 'true';
        nickname.focus();
        return;
      }
      const avatar = new FormData(form).get('avatar');
      currentPlayer.save({
        nickname: chosen,
        avatar: isAvatarId(avatar) ? avatar : DEFAULT_AVATAR,
        branch: isBranch(branch.value) ? branch.value : undefined,
      });
      goToHub();
    });

    // Otherwise the Hub's keys, such as W, A, S and D, could not be typed.
    this.input.keyboard?.disableGlobalCapture();
    this.events.once('shutdown', () => {
      this.input.keyboard?.enableGlobalCapture();
      page.remove();
      window.scrollTo(0, 0); // a phone's keyboard can leave the page scrolled
    });

    if (!isTouch) nickname.focus();
    showing(this, { scene: 'choose-player' });
  }

  private formHtml(canGoBack: boolean): string {
    const avatars = AVATARS.map(
      ({ id, name }) => `
        <label class="avatar">
          <input type="radio" name="avatar" value="${id}" />
          <img src="${this.textures.getBase64(avatarPicture(this, id))}" alt="" />${name}
        </label>`,
    );
    return `
      <form novalidate>
        <h1>WHO ARE YOU?</h1>
        <div class="fields">
          <label>Nickname
            <input type="text" name="nickname" maxlength="${NICKNAME_LENGTH.longest}" autocomplete="off"
              autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-describedby="nickname-note" />
          </label>
          <label>Branch (optional)
            <select name="branch">
              <option value="">Not telling</option>
              ${BRANCHES.map((branch) => `<option>${branch}</option>`).join('')}
            </select>
          </label>
        </div>
        <p class="note" id="nickname-note" role="status">Others may see this, so don't use your full name.</p>
        <fieldset><legend>Avatar</legend>${avatars.join('')}</fieldset>
        <div class="buttons">
          <button type="submit">${canGoBack ? 'Save' : 'Enter campus'}</button>
          ${canGoBack ? '<button type="button">Cancel</button>' : ''}
        </div>
      </form>`;
  }
}

function find<T extends Element>(page: Element, selector: string, type: new () => T): T {
  const found = page.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`The player form has no ${selector}`);
  return found;
}
