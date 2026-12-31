import Phaser from 'phaser';
import { COLOURS, css } from '../../core/look';
import { addText } from '../../core/text';
import { ITEM_LABELS, ITEM_SHORT_KEYS, type StationState } from './logic';
import { SHARP_SCALE, STATION, itemPicture, stationPicture } from './pictures';

const BAR = { x: -24, y: 25, width: 122, height: 9 } as const;

/** A big button that cooks one thing, in the style of the shared `Button`. It shows how the food is doing. */
export class StationButton extends Phaser.GameObjects.Container {
  readonly #back: Phaser.GameObjects.Image;
  readonly #barBack: Phaser.GameObjects.Rectangle;
  readonly #bar: Phaser.GameObjects.Rectangle;
  readonly #name: Phaser.GameObjects.Text;
  readonly #status: Phaser.GameObjects.Text;
  readonly #picture: Phaser.GameObjects.Image;
  readonly #size: number;
  #drawn = '';

  constructor(scene: Phaser.Scene, x: number, y: number, { item }: StationState, onPress: () => void) {
    super(scene, x, y);
    this.#back = scene.add.image(0, STATION.lip / 2, stationPicture(scene, false, false)).setScale(SHARP_SCALE);
    this.#barBack = scene.add.rectangle(BAR.x, BAR.y, BAR.width, BAR.height, COLOURS.panelEdge).setOrigin(0, 0.5);
    this.#bar = scene.add.rectangle(BAR.x, BAR.y, BAR.width, BAR.height, COLOURS.yellow).setOrigin(0, 0.5);
    this.#picture = scene.add.image(-70, 0, itemPicture(item)).setDisplaySize(66, 66);
    this.#size = this.#picture.scale;
    this.#name = addText(scene, -28, -22, ITEM_LABELS[item], { size: 18, fit: 100 }).setOrigin(0, 0.5);
    this.#status = addText(scene, -28, 4, '', { size: 14 }).setOrigin(0, 0.5);
    const key = addText(scene, 88, -22, ITEM_SHORT_KEYS[item], { size: 17, colour: COLOURS.deep }).setOrigin(0.5);
    this.add([this.#back, this.#barBack, this.#bar, this.#picture, this.#name, this.#status, key])
      .setSize(STATION.width, STATION.height)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onPress);
    scene.add.existing(this);
  }

  /** `isNeeded` puts a ring around it. */
  draw({ status, elapsedMs, durationMs }: StationState, isNeeded: boolean): void {
    if (status === 'brewing') {
      this.#status.setText(`Cooking ${((durationMs - elapsedMs) / 1000).toFixed(1)} s`);
      this.#bar.setScale(elapsedMs / durationMs, 1);
    }
    const now = `${status}${isNeeded}`;
    if (now === this.#drawn) return;
    if (status === 'ready' && this.#drawn.startsWith('brewing')) this.#pop();
    this.#drawn = now;

    const isReady = status === 'ready';
    this.#back.setTexture(stationPicture(this.scene, isReady, isNeeded));
    for (const part of [this.#barBack, this.#bar]) part.setVisible(status === 'brewing');
    const colour = css(isReady ? COLOURS.deep : COLOURS.cream);
    this.#name.setColor(colour);
    this.#status.setColor(status === 'idle' ? css(isNeeded ? COLOURS.yellow : COLOURS.faded) : colour);
    if (status !== 'brewing') {
      const idle = durationMs === 0 ? 'Add now' : `Cook, ${durationMs / 1000} s`;
      this.#status.setText(isReady ? 'READY! Pick up' : idle);
    }
    this.#status.setY(status === 'brewing' ? 2 : 8);
  }

  #pop(): void {
    this.scene.tweens.add({ targets: this.#picture, scale: { from: this.#size * 1.35, to: this.#size }, duration: 260, ease: 'Back.out' });
  }
}
