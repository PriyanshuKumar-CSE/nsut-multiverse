import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';

interface TagLook {
  size: number;
  fill?: number;
  colour?: number;
  /** Starts a new line before the words get this wide. */
  wrap?: number;
  height?: number;
}

/** Words on a small panel that fits them. They can change at any time. */
export class Tag extends Phaser.GameObjects.Container {
  readonly #back: Phaser.GameObjects.Graphics;
  readonly #words: Phaser.GameObjects.Text;
  readonly #least: number;
  #fill: number;

  constructor(scene: Phaser.Scene, x: number, y: number, { size, fill = COLOURS.deep, colour, wrap, height = 0 }: TagLook) {
    super(scene, x, y);
    this.#fill = fill;
    this.#least = height;
    this.#back = new Phaser.GameObjects.Graphics(scene);
    this.#words = addText(scene, 0, 0, '', { size, colour, wrap, align: 'center' }).setOrigin(0.5);
    this.add([this.#back, this.#words]);
    scene.add.existing(this);
  }

  /** Shows these words, or nothing at all. */
  say(words: string | undefined, fill = this.#fill): this {
    this.setVisible(words !== undefined);
    if (words === undefined || (words === this.#words.text && fill === this.#fill)) return this;
    this.#fill = fill;
    this.#words.setText(words);
    const [width, height] = [this.#words.width + 14, Math.max(this.#least, this.#words.height)];
    this.setSize(width, height);
    this.#back.clear().fillStyle(fill, 0.95).fillRoundedRect(-width / 2, -height / 2, width, height, Math.min(9, height / 3));
    return this;
  }
}
