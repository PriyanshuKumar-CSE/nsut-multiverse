import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';
import { HUD_DEPTH } from './scenery';

const BOARD = { x: 12, y: 10, width: 252, height: 96 } as const;

/** What has been done and what is needed, in the top left corner. */
export class Scoreboard extends Phaser.GameObjects.Container {
  readonly #title: Phaser.GameObjects.Text;
  readonly #number: Phaser.GameObjects.Text;
  readonly #unit: Phaser.GameObjects.Text;
  readonly #tries: Phaser.GameObjects.Graphics;
  readonly #tryWord: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    super(scene, BOARD.x, BOARD.y);
    const back = scene.add.graphics().fillStyle(COLOURS.deep, 0.94).fillRoundedRect(0, 0, BOARD.width, BOARD.height, 13);
    this.#title = addText(scene, 10, 4, '', { size: 14, colour: COLOURS.mint });
    this.#number = addText(scene, 10, 22, '', { size: 30, colour: COLOURS.yellow });
    this.#unit = addText(scene, 0, 35, '', { size: 15 });
    this.#tries = scene.add.graphics();
    this.#tryWord = addText(scene, 134, 68, '', { size: 14, colour: COLOURS.faded });
    this.add([back, this.#title, this.#number, this.#unit, this.#tries, this.#tryWord]).setDepth(HUD_DEPTH);
    scene.add.existing(this);
  }

  /** `tries` has true for each ball or shot that is over. */
  show(title: string, number: string, unit: string, tries: readonly boolean[], tryWord: string): void {
    this.#title.setText(title);
    this.#number.setText(number);
    this.#unit.setText(unit).setX(this.#number.x + this.#number.width + 2);
    this.#tryWord.setText(`${tries.filter((isOver) => !isOver).length} ${tryWord} LEFT`).setX(20 + tries.length * 19);
    this.#tries.clear();
    tries.forEach((isOver, index) => {
      const x = 22 + index * 19;
      if (isOver) this.#tries.lineStyle(3, COLOURS.faded).lineBetween(x - 4, 76, x + 4, 84).lineBetween(x + 4, 76, x - 4, 84);
      else this.#tries.fillStyle(COLOURS.yellow).fillCircle(x, 80, 6.5);
    });
  }
}
