import Phaser from 'phaser';
import { shadeLeft, showCampusBehind, viewOfBuilding } from './campus-behind';
import type { Dimension } from './dimensions';
import { COLOURS } from './look';
import { addMenu } from './menu';
import { LEFT, MAIN_BUTTON } from './screen';
import { showing } from './showing';
import { addHeading, addKicker, addText } from './text';

/** Shown for a Dimension whose Mission isn't ready. */
export class UnderConstructionScene extends Phaser.Scene {
  constructor() {
    super('under-construction');
  }

  create({ dimension }: { dimension: Dimension }): void {
    showCampusBehind(this, viewOfBuilding(dimension.id));
    this.addTape(760, 250, 9, 'COME BACK LATER');
    this.addTape(720, 330, -13, 'NOT READY YET');
    shadeLeft(this);

    addKicker(this, 82, `${dimension.sign} DIMENSION`);
    addHeading(this, 114, 'UNDER', { size: 72 });
    addHeading(this, 182, 'CONSTRUCTION', { size: 62, colour: COLOURS.yellow });
    addText(this, LEFT, 296, dimension.excuse, { size: 22, wrap: 420 }).setLineSpacing(5);
    addMenu(this, [
      { ...MAIN_BUTTON, label: 'Back to campus', onChoose: () => this.scene.start('hub', { from: dimension.id }) },
    ]);
    showing(this, { scene: `under-construction:${dimension.id}` });
  }

  /** Warning tape, right across the screen and beyond. */
  private addTape(x: number, y: number, angle: number, words: string): void {
    const [length, width, edge] = [1400, 38, 4];
    const strip = this.add
      .graphics()
      .fillStyle(COLOURS.yellow)
      .fillRect(-length / 2, -width / 2, length, width)
      .fillStyle(COLOURS.deep)
      .fillRect(-length / 2, -width / 2, length, edge)
      .fillRect(-length / 2, width / 2 - edge, length, edge);
    const tape = this.add.container(x, y, strip).setAngle(angle);
    for (let along = -600; along <= 600; along += 270) {
      tape.add(addText(this, along, 0, words, { size: 20, colour: COLOURS.deep, isHeading: true }).setOrigin(0.5));
    }
  }
}
