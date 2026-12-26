import Phaser from 'phaser';
import { addMenu } from './menu';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    addCentredText(this, 190, 'NSUT: THE MULTIVERSE', 60, '#ffd84d').setFontStyle('bold');
    addCentredText(this, 260, 'BRAINROT EDITION', 30, '#7df9c9');
    addCentredText(this, 330, 'Attendance still compulsory.', 22);
    addMenu(this, [
      {
        label: 'Play',
        x: SCREEN.width / 2,
        y: 430,
        onChoose: () => this.scene.start('mission-list'),
      },
    ]);
    showing(this, { scene: 'title' });
  }
}
