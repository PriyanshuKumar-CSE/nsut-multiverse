import Phaser from 'phaser';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import type { FinishedMission } from './mission-rules';
import { playMission } from './missions';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('result');
  }

  create({ mission, result }: { mission: MissionInfo; result: FinishedMission }): void {
    const won = result.outcome === 'win';
    addCentredText(this, 80, won ? 'MISSION PASSED' : 'MISSION FAILED', 48, won ? '#7df9c9' : '#ff7a8a');
    addCentredText(this, 150, `New Title: ${result.title}`, 30, '#ffd84d');
    addCentredText(this, 235, result.reason, 24);
    addCentredText(this, 325, `Score: ${result.score} / 1000`, 28);

    addMenu(this, [
      { label: 'Retry', x: SCREEN.width / 2 - 215, y: 440, onChoose: () => playMission(this, mission) },
      {
        label: 'Leave',
        x: SCREEN.width / 2 + 215,
        y: 440,
        onChoose: () => this.scene.start('mission-list'),
      },
    ]);
    showing(this, { scene: 'result', outcome: result.outcome });
  }
}
