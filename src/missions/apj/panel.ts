import type Phaser from 'phaser';
import { SCREEN } from '../../core/screen';

const LOOK = { shade: 0x08191c, fill: 0x102728, edge: 0x99eed1 } as const;

/** A big panel over a darker Mission. The dark part catches every touch, so nothing behind it moves. */
export function makePanel(scene: Phaser.Scene, left: number, top: number, width: number, height: number): Phaser.GameObjects.GameObject[] {
  return [
    scene.add.rectangle(0, 0, SCREEN.width, SCREEN.height, LOOK.shade, 0.7).setOrigin(0).setInteractive(),
    scene.add
      .graphics()
      .fillStyle(LOOK.fill)
      .fillRoundedRect(left, top, width, height, 20)
      .lineStyle(1, LOOK.edge, 0.3)
      .strokeRoundedRect(left, top, width, height, 20),
  ];
}
