import Phaser from 'phaser';
import { currentPlayer } from './current-player';
import { playableMission } from './dimensions';
import { addMenu } from './menu';
import { missions } from './missions';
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
        onChoose: () => this.play(),
      },
    ]);
    showing(this, { scene: 'title' });
  }

  /** Goes to the Hub, choosing a player first if needed, or straight to one Mission if the link ends in ?mission=its-folder. */
  private play(): void {
    const wanted = new URLSearchParams(window.location.search).get('mission');
    const mission = wanted ? playableMission(wanted, missions) : undefined;
    if (mission) this.scene.start('how-to-play', { mission });
    else this.scene.start(currentPlayer.read() ? 'hub' : 'choose-player', {});
  }
}
