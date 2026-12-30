import Phaser from 'phaser';
import { attendanceOf } from './attendance';
import { showCampusBehind } from './campus-behind';
import { currentPlayer } from './current-player';
import { playableMission } from './dimensions';
import { FINAL_PORTAL } from './hub-map';
import { COLOURS } from './look';
import { addMenu } from './menu';
import { missions } from './missions';
import { playerProgress } from './player-progress';
import { formatAura } from './progress';
import { LEFT, MAIN_BUTTON } from './screen';
import { showing } from './showing';
import { addHeading, addKicker, addText } from './text';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    showCampusBehind(this, { at: FINAL_PORTAL, on: { x: 815, y: 250 }, zoom: 1.2, drift: 30, shade: 'left' });
    addKicker(this, 78, 'BRAINROT EDITION');
    addHeading(this, 112, 'NSUT: THE', { size: 74 });
    addHeading(this, 188, 'MULTIVERSE', { size: 86, colour: COLOURS.yellow });
    addText(this, LEFT, 320, 'Attendance still compulsory.', { size: 22 });
    const { aura, won } = playerProgress.read();
    const { percent } = attendanceOf(missions, won);
    addText(this, LEFT, 362, `${formatAura(aura)} Aura   /   ${percent}% Attendance`, { size: 16, colour: COLOURS.mint });
    addMenu(this, [{ ...MAIN_BUTTON, label: 'Play', onChoose: () => this.play() }]);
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
