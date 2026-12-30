import Phaser from 'phaser';
import { COLOURS, FONTS, css } from './look';
import type { ButtonSpot } from './screen';

export interface ButtonOptions extends ButtonSpot {
  label: string;
  /** Yellow, for the one thing most players want. The others are dark. */
  isMain?: boolean;
  textSize?: number;
  onPress: () => void;
}

const LIP = 5; // the darker edge under the button
const RING = 4;
const LIFT = 3;

/** A solid button for a mouse or a finger. x and y are its centre. For a list that also works by keyboard, use `addMenu`. */
export class Button extends Phaser.GameObjects.Container {
  readonly #art: Phaser.GameObjects.Graphics;
  readonly #label: Phaser.GameObjects.Text;
  readonly #isMain: boolean;

  constructor(scene: Phaser.Scene, { x, y, width, height, label, isMain = false, textSize = 21, onPress }: ButtonOptions) {
    super(scene, x, y);
    this.#isMain = isMain;
    this.#art = new Phaser.GameObjects.Graphics(scene);
    this.#label = new Phaser.GameObjects.Text(scene, 0, 0, label, {
      fontFamily: FONTS.body,
      fontSize: `${textSize}px`,
      color: css(isMain ? COLOURS.deep : COLOURS.cream),
      align: 'center',
      wordWrap: { width: width - 24 },
    }).setOrigin(0.5);
    this.add([this.#art, this.#label])
      .setSize(width, height)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onPress);
    this.setSelected(false);
    scene.add.existing(this);
  }

  setLabel(label: string): this {
    this.#label.setText(label);
    return this;
  }

  /** The heavy, slanted letters. */
  useHeadingFont(): this {
    this.#label.setFontFamily(FONTS.heading).setPadding(6);
    return this;
  }

  /** Lifts the button and draws a ring around it, so it doesn't depend on colour. */
  setSelected(isSelected: boolean): this {
    const { width, height } = this;
    const [left, top] = [-width / 2, -height / 2 - (isSelected ? LIFT : 0)];
    const corner = Math.min(14, height / 4);
    this.#art.clear();
    if (isSelected) {
      this.#art
        .fillStyle(COLOURS.cream)
        .fillRoundedRect(left - RING, top - RING, width + RING * 2, height + LIFT + LIP + RING * 2, corner + RING);
    }
    this.#art
      .fillStyle(this.#isMain ? COLOURS.yellowEdge : COLOURS.panelEdge)
      .fillRoundedRect(left, top, width, height + LIP + (isSelected ? LIFT : 0), corner)
      .fillStyle(this.#isMain ? COLOURS.yellow : COLOURS.panel)
      .fillRoundedRect(left, top, width, height, corner);
    this.#label.setY(isSelected ? -LIFT : 0);
    return this;
  }
}
