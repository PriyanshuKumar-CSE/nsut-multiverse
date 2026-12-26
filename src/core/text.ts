import type Phaser from 'phaser';
import { SCREEN } from './screen';

/** Adds text centred across the screen. Long lines wrap. */
export function addCentredText(
  scene: Phaser.Scene,
  y: number,
  text: string,
  size: number,
  colour = '#ffffff',
): Phaser.GameObjects.Text {
  return scene.add
    .text(SCREEN.width / 2, y, text, {
      fontFamily: 'monospace',
      fontSize: `${size}px`,
      color: colour,
      align: 'center',
      wordWrap: { width: SCREEN.width - 120 },
    })
    .setOrigin(0.5);
}
