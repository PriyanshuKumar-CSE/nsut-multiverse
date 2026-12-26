import Phaser from 'phaser';
import { SCREEN } from './screen';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    const centreX = SCREEN.width / 2;

    this.add
      .text(centreX, 215, 'NSUT: THE MULTIVERSE', {
        fontFamily: 'monospace',
        fontSize: '60px',
        fontStyle: 'bold',
        color: '#ffd84d',
      })
      .setOrigin(0.5);

    this.add
      .text(centreX, 285, 'BRAINROT EDITION', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: '#7df9c9',
      })
      .setOrigin(0.5);

    this.add
      .text(centreX, 400, 'Portals opening soon. Attendance still compulsory.', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    // Lets the browser tests see which scene is showing.
    this.game.canvas.parentElement?.setAttribute('data-scene', 'title');
  }
}
