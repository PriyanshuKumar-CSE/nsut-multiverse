import Phaser from 'phaser';
import type { Dimension } from './dimensions';
import { addMenu } from './menu';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

/** Shown for a Dimension whose Mission isn't ready. */
export class UnderConstructionScene extends Phaser.Scene {
  constructor() {
    super('under-construction');
  }

  create({ dimension }: { dimension: Dimension }): void {
    const stripes = this.add.graphics();
    for (const y of [0, SCREEN.height - 28]) {
      stripes.fillStyle(0xffd84d).fillRect(0, y, SCREEN.width, 28);
      stripes.fillStyle(0x160c2e);
      for (let x = -28; x < SCREEN.width; x += 56) {
        stripes.fillPoints(
          [{ x, y: y + 28 }, { x: x + 28, y }, { x: x + 56, y }, { x: x + 28, y: y + 28 }].map(
            (point) => new Phaser.Math.Vector2(point.x, point.y),
          ),
          true,
        );
      }
    }

    addCentredText(this, 110, dimension.sign, 36);
    addCentredText(this, 175, 'UNDER CONSTRUCTION', 48, '#ffd84d');
    addCentredText(this, 280, dimension.excuse, 26);
    addMenu(this, [
      {
        label: 'Back to campus',
        x: SCREEN.width / 2,
        y: 420,
        onChoose: () => this.scene.start('hub', { from: dimension.id }),
      },
    ]);
    showing(this, { scene: `under-construction:${dimension.id}` });
  }
}
