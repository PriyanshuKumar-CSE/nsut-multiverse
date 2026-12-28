/** Text in a box. Used for speech, buttons and name plates. */
export class Bubble {
  readonly box: Phaser.GameObjects.Rectangle;
  readonly text: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    { x, y, width, height, size, fill, colour }: {
      x: number;
      y: number;
      width: number;
      height: number;
      /** Of the letters. */
      size: number;
      fill: number;
      /** Of the letters. */
      colour: string;
    },
  ) {
    this.box = scene.add.rectangle(x, y, width, height, fill).setStrokeStyle(3, 0x1d1238);
    this.text = scene.add
      .text(x, y, '', {
        fontFamily: 'monospace',
        fontSize: `${size}px`,
        color: colour,
        align: 'center',
        wordWrap: { width: width - 20 },
      })
      .setOrigin(0.5);
  }

  /** Shows these words, or hides the whole bubble if there are none. */
  say(words: string | undefined): this {
    this.box.setVisible(words !== undefined);
    this.text.setVisible(words !== undefined).setText(words ?? '');
    return this;
  }

  /** Changes the colour of the box, and how faded it looks. */
  paint(fill: number, alpha = 1): this {
    this.box.setFillStyle(fill).setAlpha(alpha);
    this.text.setAlpha(alpha);
    return this;
  }
}
