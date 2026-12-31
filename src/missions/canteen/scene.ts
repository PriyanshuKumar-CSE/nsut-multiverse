import type Phaser from 'phaser';
import { currentPlayer } from '../../core/current-player';
import { avatarBack } from '../../core/avatar-back';
import { AVATAR_ORIGIN } from '../../core/avatar-art';
import { COLOURS, css } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { Hud } from './hud';
import { KitchenView, SLOT_X, kitchenHint, type Slot } from './kitchen-view';
import { ITEM_SHORT_KEYS, ITEM_TYPES, createInitialState, selectTicket, serveOrGrab, stepGame, useStation, type CanteenState, type ItemType } from './logic';
import { COUNTER, LAYER, counterPicture, loadPictures, roomPicture } from './pictures';
import { SamosaView, samosaHint } from './samosa-view';
import { Sounds } from './sounds';

const STAGE_WORDS = {
  1: ['LUNCH RUSH', 'Cook what they ask for, then serve'],
  2: ['DOUBLE ORDERS', 'Two things on every tray. Cook side by side'],
  3: ['THE LAST SAMOSA', 'Get it before the crowd does'],
} as const;

export class CanteenScene extends MissionScene {
  private state!: CanteenState;
  private avatar!: AvatarId;
  private player!: Phaser.GameObjects.Sprite;
  private sounds!: Sounds;
  private hud!: Hud;
  private kitchen?: KitchenView;
  private samosa?: SamosaView;
  private banner?: Phaser.GameObjects.Container;

  preload(): void {
    loadPictures(this);
  }

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.state = createInitialState({ startStage: this.startStage, isDemo: this.isDemo });
    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.kitchen = this.samosa = this.banner = undefined;
    this.sounds = new Sounds(this);
    this.add.image(0, 0, roomPicture(this)).setOrigin(0);
    this.add.image(0, COUNTER.far, counterPicture(this)).setOrigin(0).setDepth(LAYER.counter);
    this.player = this.add.sprite(0, 0, avatarBack(this, this.avatar, { size: 1 })).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.setPlayer(this.player); // for Potato Mode
    this.hud = new Hud(this);
    this.addKeys();
    this.beginStage();
    this.draw(0);
  }

  // delta stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.state.status !== 'playing') return;
    this.change(() => stepGame(this.state, delta));
    if (this.state.status === 'playing') this.draw(delta / 1000);
  }

  private addKeys(): void {
    // Phaser sends a press again if another key moves in the same frame, which happens on slow computers.
    const used = new WeakSet<KeyboardEvent>();
    const onKey = (name: string, action: () => void) =>
      this.input.keyboard?.addKey(name).on('down', (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
        // A key still held after a Random Event isn't a new press. Shift is for the presenter's cues in a demo.
        if (used.has(event) || event.repeat || event.shiftKey) return;
        used.add(event);
        action();
      });
    (['ONE', 'TWO', 'THREE'] as const).forEach((name, slot) => {
      onKey(name, () => this.choose(slot as Slot));
      onKey(`NUMPAD_${name}`, () => this.choose(slot as Slot));
    });
    for (const item of ITEM_TYPES) onKey(ITEM_SHORT_KEYS[item], () => this.cook(item));
    onKey('SPACE', () => this.serve());
  }

  // ---- What the player does ----

  private choose(slot: Slot): void {
    this.change(() => selectTicket(this.state, slot));
  }

  private cook(item: ItemType): void {
    this.change(() => useStation(this.state, item));
  }

  private serve(): void {
    this.change(() => serveOrGrab(this.state));
  }

  // ---- What happens then ----

  /** Runs one of the rules, then shows and plays whatever it did. */
  private change(rule: () => void): void {
    const { state } = this;
    if (state.status !== 'playing') return;
    const before = {
      stage: state.stage,
      served: state.totalServed,
      wrong: state.wrongTrays,
      expired: state.expiredTickets,
      missed: state.missedGrabs,
      grabs: state.boss.playerGrabs,
      chosen: state.selectedTicketSlot,
      ids: state.tickets.map((ticket) => ticket?.id),
      onTrays: countFood(state),
      cooking: ITEM_TYPES.filter((item) => state.stations[item].status === 'brewing'),
    };
    rule();

    // Whoever is gone was served, or walked out.
    const wasServed = state.totalServed > before.served;
    before.ids.forEach((id, slot) => {
      if (id === undefined || state.tickets[slot]?.id === id) return;
      this.kitchen?.wave(slot as Slot, id, wasServed);
      this.say(wasServed ? 'Served!' : 'Left hungry! -150', wasServed, SLOT_X[slot]);
    });
    if (state.expiredTickets > before.expired) this.sounds.play('left');
    if (state.wrongTrays > before.wrong) {
      this.say('Wrong tray! -75', false, SLOT_X[before.chosen ?? 1]);
      this.sounds.play('bad');
    }
    if (state.missedGrabs > before.missed) {
      this.say('Missed! -50', false);
      this.sounds.play('bad');
      this.cameras.main.shake(130, 0.004);
    }
    if (state.boss.playerGrabs > before.grabs) {
      this.say('Nice grab!', true);
      this.sounds.play('good');
      this.samosa?.bounce();
    }
    if (wasServed) this.sounds.play('good');
    else if (countFood(state) > before.onTrays) this.sounds.play('add');
    else if (ITEM_TYPES.some((item) => state.stations[item].status === 'brewing' && !before.cooking.includes(item))) this.sounds.play('tap');
    if (before.cooking.some((item) => state.stations[item].status === 'ready')) this.sounds.play('ready');

    if (state.result) this.finish(state.result);
    else if (state.stage !== before.stage) this.beginStage();
  }

  private beginStage(): void {
    const { state, player, avatar } = this;
    this.stageStarted(state.stage);
    this.kitchen?.destroy();
    this.kitchen = undefined;
    if (state.stage === 3) this.samosa = new SamosaView(this, player, avatar, () => this.serve());
    else {
      this.kitchen = new KitchenView(this, player, avatar, state, {
        choose: (slot) => this.choose(slot),
        cook: (item) => this.cook(item),
        serve: () => this.serve(),
      });
    }
    this.sounds.play('stage');
    this.showBanner();
  }

  private showBanner(): void {
    this.banner?.destroy();
    const [title, goal] = STAGE_WORDS[this.state.stage];
    const words = [
      addText(this, 0, -15, title, { size: 34, colour: COLOURS.yellow, isHeading: true }).setOrigin(0.5),
      addText(this, 0, 21, goal, { size: 18 }).setOrigin(0.5),
    ];
    const back = this.add.graphics().fillStyle(COLOURS.deep, 0.95).fillRoundedRect(-216, -43, 432, 86, 16);
    const banner = this.add.container(SCREEN.width / 2, 276, [back, ...words]).setDepth(LAYER.message);
    this.banner = banner;
    this.tweens.add({ targets: banner, alpha: 0, delay: 1700, duration: 300, onComplete: () => banner.destroy() });
  }

  /** Words that float up and go away. */
  private say(words: string, isGood: boolean, x: number = SCREEN.width / 2): void {
    const text = addText(this, x, 136, words, { size: 30, isHeading: true, colour: isGood ? COLOURS.mint : COLOURS.coral })
      .setOrigin(0.5)
      .setStroke(css(COLOURS.deep), 8)
      .setDepth(LAYER.message - 1);
    this.tweens.add({ targets: text, y: 100, alpha: { from: 1, to: 0 }, duration: 1000, ease: 'Quad.in', onComplete: () => text.destroy() });
  }

  private draw(seconds: number): void {
    const { state } = this;
    this.kitchen?.draw(state, seconds);
    this.samosa?.draw(state, seconds);
    this.hud.draw(state, state.stage === 3 ? samosaHint(state) : kitchenHint(state));
  }
}

const countFood = ({ tickets }: CanteenState): number => tickets.reduce((count, ticket) => count + (ticket?.tray.length ?? 0), 0);
