import Phaser from 'phaser';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import { playMission } from './missions';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

export class HowToPlayScene extends Phaser.Scene {
  constructor() {
    super('how-to-play');
  }

  create({ mission }: { mission: MissionInfo }): void {
    addCentredText(this, 130, mission.name, 44, '#ffd84d');
    addCentredText(this, 260, mission.howToPlay, 26);
    addMenu(this, [
      { label: 'Start', x: SCREEN.width / 2, y: 400, onChoose: () => playMission(this, mission) },
      {
        label: 'Leave',
        x: SCREEN.width / 2,
        y: 476,
        onChoose: () => this.scene.start('hub', { from: mission.id }),
      },
    ]);
    showing(this, { scene: 'how-to-play' });
  }
}
