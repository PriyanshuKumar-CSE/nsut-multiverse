import Phaser from 'phaser';
import { showCampusBehind, viewOfBuilding } from './campus-behind';
import { DIMENSIONS } from './dimensions';
import { COLOURS } from './look';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import { playMission } from './missions';
import { LEFT, MAIN_BUTTON, OTHER_BUTTON } from './screen';
import { showing } from './showing';
import { addHeading, addKicker, addText } from './text';

const WORDS_BOTTOM = MAIN_BUTTON.y - MAIN_BUTTON.height / 2 - 16;

export class HowToPlayScene extends Phaser.Scene {
  constructor() {
    super('how-to-play');
  }

  create({ mission }: { mission: MissionInfo }): void {
    showCampusBehind(this, { ...viewOfBuilding(mission.id), shade: 'left' });
    const dimension = DIMENSIONS.find(({ id }) => id === mission.id);
    addKicker(this, 64, dimension ? `${dimension.sign} DIMENSION` : 'SAMPLE');
    this.addWords(mission);
    addMenu(this, [
      { ...MAIN_BUTTON, label: 'Start', onChoose: () => playMission(this, mission) },
      { ...OTHER_BUTTON, label: 'Leave', onChoose: () => this.scene.start('hub', { from: mission.id }) },
    ]);
    showing(this, { scene: 'how-to-play' });
  }

  /** Every Mission writes its own words, so long ones get smaller letters. */
  private addWords({ name, howToPlay }: MissionInfo): void {
    const heading = addHeading(this, 108, name, { size: 54, colour: COLOURS.yellow, wrap: 460 }).setLineSpacing(-10);
    const words = addText(this, LEFT, 0, howToPlay, { size: 22, wrap: 430 }).setLineSpacing(5);
    for (let smaller = 0; smaller < 8; smaller++) {
      heading.setFontSize(54 - smaller * 3);
      words.setFontSize(22 - smaller * 0.75).setY(heading.y + heading.height + 14);
      if (words.y + words.height <= WORDS_BOTTOM) return;
    }
  }
}
