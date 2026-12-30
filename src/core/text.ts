import Phaser from 'phaser';
import { COLOURS, FONTS, css } from './look';
import { LEFT, SCREEN } from './screen';

export interface TextLook {
  size: number;
  colour?: number;
  /** The heavy, slanted letters, for a few big words. */
  isHeading?: boolean;
  /** Starts a new line before the text gets this wide. */
  wrap?: number;
  /** Shrinks the letters until the text is this narrow. */
  fit?: number;
  /** Shrinks the letters until the text is this short, after wrapping. */
  fitHeight?: number;
  align?: 'left' | 'center';
  /** Extra space between letters. */
  spacing?: number;
}

const SMALLEST = 12;
/** How much big headings climb to the right. */
export const SLANT = -4;

/** Adds text in the game's fonts. x and y are its top left corner. */
export function addText(scene: Phaser.Scene, x: number, y: number, text: string, look: TextLook): Phaser.GameObjects.Text {
  const { size, colour = COLOURS.cream, isHeading = false, wrap, fit = Infinity, fitHeight = Infinity, align = 'left', spacing = 0 } = look;
  const words = scene.add.text(x, y, text, {
    fontFamily: isHeading ? FONTS.heading : FONTS.body,
    fontSize: `${size}px`,
    color: css(colour),
    align,
    padding: { x: 4, y: 4 }, // slanted letters stick out
    ...(wrap ? { wordWrap: { width: wrap } } : {}),
  });
  words.setLetterSpacing(spacing);
  for (let smaller = size - 1; (words.width > fit || words.height > fitHeight) && smaller >= SMALLEST; smaller--) {
    words.setFontSize(smaller);
  }
  return words;
}

/** Adds text centred across the screen. Long lines wrap. */
export function addCentredText(
  scene: Phaser.Scene,
  y: number,
  text: string,
  size: number,
  colour: number | string = COLOURS.cream,
): Phaser.GameObjects.Text {
  return addText(scene, SCREEN.width / 2, y, text, { size, wrap: SCREEN.width - 120, align: 'center' })
    .setColor(typeof colour === 'string' ? colour : css(colour))
    .setOrigin(0.5);
}

/** A huge word or two, climbing to the right from the left edge of the words. */
export const addHeading = (scene: Phaser.Scene, y: number, text: string, look: Omit<TextLook, 'isHeading'>) =>
  addText(scene, LEFT, y, text, { ...look, isHeading: true }).setAngle(SLANT);

/** A short line in small letters, above a heading. */
export const addKicker = (scene: Phaser.Scene, y: number, text: string) =>
  addText(scene, LEFT, y, text, { size: 15, colour: COLOURS.mint, spacing: 3 });

/** Text on a small dark panel. x and y are its top left corner. */
export class Pill extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    { size = 18, height = 40, ...look }: Partial<TextLook> & { height?: number } = {},
  ) {
    super(scene, x, y);
    const words = addText(scene, 12, height / 2, text, { size, ...look }).setOrigin(0, 0.5);
    this.setSize(words.width + 24, height);
    const back = new Phaser.GameObjects.Graphics(scene);
    back.fillStyle(COLOURS.deep, 0.94).fillRoundedRect(0, 0, this.width, height, 11);
    this.add([back, words]);
    scene.add.existing(this);
  }

  /** Where the next pill in a row should start. */
  get nextX(): number {
    return this.x + this.width + 8;
  }
}
