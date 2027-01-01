import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';

/** Text in a rounded box. Used for speech, buttons and name plates. */
export class Bubble {
  readonly text: Phaser.GameObjects.Text;
  readonly #box: Phaser.GameObjects.Graphics;
  readonly #width: number;
  readonly #height: number;
  #fill: number;

  constructor(
    scene: Phaser.Scene,
    { x, y, width, height, fill, textSize, isHeading, textColour = COLOURS.cream }: {
      x: number;
      y: number;
      width: number;
      height: number;
      fill: number;
      textSize: number;
      isHeading?: boolean;
      textColour?: number;
    },
  ) {
    this.#width = width;
    this.#height = height;
    this.#fill = fill;
    this.#box = scene.add.graphics({ x, y });
    this.#drawBox();
    this.text = addText(scene, x, y, '', { size: textSize, colour: textColour, isHeading, wrap: width - 20, align: 'center' }).setOrigin(0.5);
  }

  /** Shows these words, or hides the whole bubble if there are none. */
  say(words: string | undefined): this {
    this.#box.setVisible(words !== undefined);
    this.text.setVisible(words !== undefined).setText(words ?? '');
    return this;
  }

  /** Changes the colour of the box, and how faded it looks. */
  paint(fill: number, alpha = 1): this {
    if (fill !== this.#fill) {
      this.#fill = fill;
      this.#drawBox();
    }
    this.#box.setAlpha(alpha);
    this.text.setAlpha(alpha);
    return this;
  }

  /** Keeps it still on the screen while the camera moves, this far in front. */
  onGlass(depth: number): this {
    this.#box.setScrollFactor(0);
    this.text.setScrollFactor(0);
    return this.inFront(depth);
  }

  inFront(depth: number): this {
    this.#box.setDepth(depth);
    this.text.setDepth(depth);
    return this;
  }

  /** Makes it a button. */
  onPress(action: () => void): this {
    const area = new Phaser.Geom.Rectangle(-this.#width / 2, -this.#height / 2, this.#width, this.#height);
    this.#box
      .setInteractive({ hitArea: area, hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true })
      .on('pointerdown', action);
    return this;
  }

  #drawBox(): void {
    const [width, height] = [this.#width, this.#height];
    this.#box.clear().fillStyle(this.#fill).fillRoundedRect(-width / 2, -height / 2, width, height, Math.min(14, height / 3));
  }
}
