import Phaser from 'phaser';
import { addMenu } from './menu';
import { missions } from './missions';
import { MENU_COLUMNS } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

/** A plain list of playable Missions, until the Hub is built (#3). */
export class MissionListScene extends Phaser.Scene {
  constructor() {
    super('mission-list');
  }

  create(): void {
    addCentredText(this, 60, 'PICK A MISSION', 40, '#ffd84d');
    addMenu(
      this,
      missions
        .filter((mission) => mission.status === 'playable')
        // The sample stays first, where the browser tests expect it. Goes away with this list.
        .sort((a, b) => Number(b.id === 'sample') - Number(a.id === 'sample'))
        .map((mission, index) => ({
          label: mission.name,
          x: index % 2 === 0 ? MENU_COLUMNS.left : MENU_COLUMNS.right,
          y: 150 + Math.floor(index / 2) * 76,
          onChoose: () => this.scene.start('how-to-play', { mission }),
        })),
    );
    showing(this, { scene: 'mission-list' });
  }
}
