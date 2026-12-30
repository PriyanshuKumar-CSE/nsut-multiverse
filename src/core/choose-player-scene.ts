import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture } from './avatar-art';
import { showCampusBehind } from './campus-behind';
import './choose-player.css';
import { currentPlayer } from './current-player';
import { COLOURS, FONTS, css } from './look';
import { AVATARS, BRANCHES, DEFAULT_AVATAR, NICKNAME_LENGTH, isAvatarId, isBranch, nicknameProblem, tidyNickname } from './player';
import { showing } from './showing';

interface ChoosePlayerData {
  /** Where the player was standing in the Hub, if they came to change something. */
  at?: { x: number; y: number };
}

/** Where the chosen Avatar stands, beside the form. */
const SPOT = { x: 795, feet: 480 } as const;

/** Choosing a nickname, Avatar and branch. It is a web form because phones only open their keyboard for one. */
export class ChoosePlayerScene extends Phaser.Scene {
  constructor() {
    super('choose-player');
  }

  create({ at }: ChoosePlayerData): void {
    showCampusBehind(this, { at: { x: 960, y: 375 }, on: { x: 780, y: 270 }, zoom: 1.9 });

    const page = document.createElement('div');
    page.className = 'choose-player';
    for (const [name, colour] of Object.entries(COLOURS)) page.style.setProperty(`--${name}`, css(colour));
    for (const [name, font] of Object.entries(FONTS)) page.style.setProperty(`--${name}`, font);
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

    const chosenAvatar = () => {
      const avatar = new FormData(form).get('avatar');
      return isAvatarId(avatar) ? avatar : DEFAULT_AVATAR;
    };
    const closeUp = () => avatarPicture(this, chosenAvatar(), { size: 5 });
    const model = this.add.image(SPOT.x, SPOT.feet, closeUp()).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    form.addEventListener('change', () => {
      if (model.texture.key === closeUp()) return; // they changed something else
      model.setTexture(closeUp());
      this.tweens.add({ targets: model, scaleY: { from: 0.94, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    });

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
      currentPlayer.save({
        nickname: chosen,
        avatar: chosenAvatar(),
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
          <img src="${this.textures.getBase64(avatarPicture(this, id, { size: 3 }))}" alt="" />${name}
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
