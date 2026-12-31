import type Phaser from 'phaser';
import { MissionScene } from '../../core/mission';
import { avatarPicture } from '../../core/avatar-art';
import { DEFAULT_AVATAR } from '../../core/player';
import { currentPlayer } from '../../core/current-player';
import { playerProgress } from '../../core/player-progress';
import { COLOURS as C, css } from '../../core/look';
import { addText } from '../../core/text';
import { advance, clubs, duration, goal, inbox, label, resolve, whack, type Inbox } from './logic';
import { drawMoles } from './art';

const keys = 'QWEASDZXC';
const titles = { 1: 'The task pile', 2: 'Quick call?', 3: 'The Unread WhatsApp Group' };
const hints = {
  1: 'Big tasks take three hits.',
  2: 'Close calls to keep working.',
  3: 'Skip IMPORTANT. It adds 10 unread.',
};

export class SocietyScene extends MissionScene {
  private state!: Inbox;
  private selected = 0;
  private done = false;
  private slots!: ReturnType<SocietyScene['makeSlot']>[];
  private prompt!: Phaser.GameObjects.Container;
  private heading!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private unread!: Phaser.GameObjects.Text;
  private feedback!: Phaser.GameObjects.Text;
  private counter!: Phaser.GameObjects.Text;
  private hammer!: Phaser.GameObjects.Image;
  private bar!: Phaser.GameObjects.Rectangle;

  private words(x: number, y: number, value: string, size: number, colour: number = C.cream, fit = 245) {
    return addText(this, x, y, value, { size, colour, fit, align: 'center' }).setOrigin(0.5);
  }

  create() {
    this.state = inbox(this.startStage);
    this.selected = 4;
    this.done = false;
    drawMoles(this);
    this.cameras.main.setBackgroundColor(C.deep);
    this.heading = this.words(337, 34, '', 25, C.yellow, 630);
    this.clock = this.words(826, 35, '', 27);
    this.bar = this.add.rectangle(20, 67, 920, 5, C.mint).setOrigin(0, 0.5);
    this.slots = Array.from(keys, (key, i) => this.makeSlot(i, key));
    this.add.graphics().fillStyle(C.quiet).fillRoundedRect(708, 88, 232, 354, 18);
    const { nickname = 'Junior', avatar = DEFAULT_AVATAR } = currentPlayer.read() ?? {};
    const player = this.add.sprite(824, 139, avatarPicture(this, avatar, { size: 1.3 }));
    this.setPlayer(player);
    this.words(824, 201, nickname, 19, C.cream, 207);
    this.words(824, 230, 'Aura  ' + playerProgress.read().aura, 17, C.mint);
    this.unread = this.words(824, 277, '', 23, C.yellow);
    this.counter = this.words(824, 314, '', 19);
    this.feedback = addText(this, 824, 381, '', {
      size: 19,
      wrap: 206,
      align: 'center',
      colour: C.mint,
    }).setOrigin(0.5);
    this.words(824, 468, 'Arrows + Enter', 17);
    this.words(824, 496, 'Tap or QWE / ASD / ZXC', 16, C.faded);
    this.hammer = this.add.image(0, 0, 'society-hammer').setVisible(false);
    const shade = this.add.rectangle(480, 270, 960, 540, C.deep, 0.83).setInteractive();
    const call = this.add.rectangle(480, 265, 416, 218, C.panel);
    const close = this.add.rectangle(480, 317, 310, 57, C.yellow).setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => this.strike(this.selected));
    this.prompt = this.add
      .container(0, 0, [
        shade,
        call,
        this.words(480, 201, 'Quick call?', 32),
        this.words(480, 248, 'Estimated duration: three semesters.', 18, C.cream, 390),
        close,
        this.words(480, 317, 'Decline  /  Enter', 21, C.deep),
      ])
      .setVisible(false);
    const bind = (name: string, fn: () => void) => this.input.keyboard?.addKey(name).on('down', fn);
    for (const [i, k] of Array.from(keys).entries())
      this.input.keyboard?.addKey(k).on('down', (_key: unknown, event: KeyboardEvent) => {
        if (!event.shiftKey && !this.state.call) this.strike(i);
      });
    bind('ENTER', () => this.strike(this.selected));
    for (const [key, offset] of Object.entries({ LEFT: 8, RIGHT: 1, UP: 6, DOWN: 3 })) {
      bind(key, () => {
        if (!this.state.call) this.selected = (this.selected + offset) % 9;
      });
    }
    this.begin();
  }

  private makeSlot(i: number, key: string) {
    const x = 131 + 228 * (i % 3),
      y = 153 + 149 * Math.floor(i / 3);
    const tile = this.add.graphics();
    tile.fillStyle(C.panel).fillRoundedRect(x - 109, y - 66, 218, 140, 15);
    tile.fillStyle(C.deep).fillEllipse(x, y + 4, 155, 46);
    tile.lineStyle(4, C.faded).strokeEllipse(x, y + 4, 155, 46);
    const focus = this.add
      .graphics()
      .lineStyle(4, C.yellow)
      .strokeRoundedRect(x - 109, y - 66, 218, 140, 15);
    const mole = this.add.image(x, y - 20, 'society-mole-0');
    this.words(x - 85, y - 42, key, 20, C.yellow);
    const badge = this.words(x, y + 45, '', 19, C.cream, 209);
    this.add
      .rectangle(x, y + 4, 218, 140, 0, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (!this.state.call) this.strike(i);
      });
    return { x, y, focus, mole, badge, serial: -1 };
  }

  private begin() {
    const stage = this.state.stage;
    this.stageStarted(stage);
    this.heading.setText('WHAC A SOC   /   ' + stage + '   /   ' + titles[stage]);
    this.feedback.setText(hints[stage]);
    for (const slot of this.slots) slot.serial = -1;
  }

  private strike(i: number) {
    if (this.done) return;
    const call = this.state.call;
    this.selected = i;
    this.feedback.setText(whack(this.state, i));
    if (!call) {
      const { x, y } = this.slots[i]!;
      this.tweens.killTweensOf(this.hammer);
      this.hammer
        .setPosition(x + 38, y - 53)
        .setAngle(35)
        .setVisible(true);
      this.tweens.add({
        targets: this.hammer,
        angle: -15,
        y: y - 18,
        duration: 85,
        yoyo: true,
        onComplete: () => {
          this.hammer.setVisible(false);
        },
      });
    }
    this.checkResult();
  }

  private checkResult() {
    const stage = this.state.stage;
    const result = resolve(this.state);
    if (result) {
      this.done = true;
      this.finish(result);
      return;
    }
    if (stage !== this.state.stage) this.begin();
  }

  override update(_now: number, delta: number) {
    if (this.done) return;
    const s = this.state;
    advance(s, delta);
    this.checkResult();
    if (this.done) return;
    const left = duration[s.stage] - s.elapsed;
    this.clock.setText(Math.ceil(left / 1000) + ' s');
    this.bar.displayWidth = (920 * left) / duration[s.stage];
    this.prompt.setVisible(s.call);
    this.unread.setText('Unread  ' + s.unread + ' / 99').setColor(css(s.unread >= 80 ? C.coral : C.yellow));
    this.counter.setText(
      s.stage === 3 ? 'Spam  ' + s.spam + ' / ' + goal : 'Cleared  ' + s.hits.reduce((a, b) => a + b, 0),
    );
    this.slots.forEach((slot, i) => {
      const task = s.slots[i];
      slot.focus.setVisible(i === this.selected);
      slot.mole.setVisible(!!task);
      slot.badge.setVisible(!!task);
      if (!task) return;
      if (slot.serial !== task.serial) {
        slot.serial = task.serial;
        this.tweens.killTweensOf(slot.mole);
        slot.mole.setTexture('society-mole-' + task.club).setScale(0.25);
        this.tweens.add({ targets: slot.mole, scale: 1, ease: 'Back.Out', duration: 185 });
      }
      slot.mole.y = slot.y - 20 + Math.sin(s.elapsed / 170 + i) * 3;
      slot.badge
        .setText(
          task.kind === 'important'
            ? '! IMPORTANT'
            : task.kind === 'big'
              ? label(task)
              : clubs[task.club] + ' / ' + label(task),
        )
        .setColor(css(task.kind === 'important' ? C.coral : C.cream));
    });
  }
}
