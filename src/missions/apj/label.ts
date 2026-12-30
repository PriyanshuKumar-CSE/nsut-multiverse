import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';

interface LabelOptions {
  /** The centre. */
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  fill?: number;
  colour?: number;
  isHeading?: boolean;
}

/** Words on a rounded panel that can change. Long words get smaller letters. */
export class Label extends Phaser.GameObjects.Container {
  readonly #back: Phaser.GameObjects.Graphics;
  readonly #words: Phaser.GameObjects.Text;
  readonly #size: number;
  #fill?: number;

  constructor(scene: Phaser.Scene, { x, y, width, height, size, fill = COLOURS.deep, colour = COLOURS.cream, isHeading }: LabelOptions) {
    super(scene, x, y);
    this.setSize(width, height);
    this.#size = size;
    this.#back = new Phaser.GameObjects.Graphics(scene);
    this.#words = addText(scene, 0, 0, '', { size, colour, isHeading, align: 'center' }).setOrigin(0.5);
    this.add([this.#back, this.#words]);
    this.paint(fill);
    scene.add.existing(this);
  }

  /** Shows these words, or hides the whole label if there are none. */
  say(words: string | undefined): this {
    this.setVisible(words !== undefined);
    if (words === undefined || words === this.#words.text) return this;
    this.#words.setFontSize(this.#size).setText(words);
    for (let size = this.#size - 1; this.#words.width > this.width - 16 && size > 11; size--) this.#words.setFontSize(size);
    return this;
  }

  paint(fill: number): this {
    if (fill === this.#fill) return this;
    this.#fill = fill;
    const { width, height } = this;
    this.#back.clear().fillStyle(fill, 0.95).fillRoundedRect(-width / 2, -height / 2, width, height, Math.min(12, height / 3));
    return this;
  }
}
