import Phaser from 'phaser';
import { DIMENSIONS } from './dimensions';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import type { FinishedMission } from './mission-rules';
import { playMission } from './missions';
import { formatAura, formatAuraChange, type Reward } from './progress';
import { MENU_COLUMNS } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

interface ResultData {
  mission: MissionInfo;
  result: FinishedMission;
  earned: Reward;
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('result');
  }

  create({ mission, result, earned }: ResultData): void {
    const won = result.outcome === 'win';
    addCentredText(this, 80, won ? 'MISSION PASSED' : 'MISSION FAILED', 48, won ? '#7df9c9' : '#ff7a8a');
    addCentredText(this, 150, `${earned.isNewTitle ? 'New Title' : 'Title'}: ${result.title}`, 30, '#ffd84d');
    addCentredText(this, 220, result.reason, 24);
    addCentredText(this, 290, `Score: ${result.score} / 1000`, 26);
    addCentredText(
      this,
      335,
      `Aura ${formatAuraChange(earned.auraChange)} (now ${formatAura(earned.progress.aura)})`,
      30,
      won ? '#7df9c9' : '#ff7a8a',
    );
    // The sample isn't a Dimension, so it has no place in the collection.
    if (earned.isNewCard && DIMENSIONS.some(({ id }) => id === mission.id)) {
      addCentredText(this, 385, `New Character Card: ${mission.card.name}`, 26, '#ffd84d');
    }

    addMenu(this, [
      { label: 'Retry', x: MENU_COLUMNS.left, y: 460, onChoose: () => playMission(this, mission) },
      {
        label: 'Leave',
        x: MENU_COLUMNS.right,
        y: 460,
        onChoose: () => this.scene.start('hub', { from: mission.id }),
      },
    ]);
    showing(this, { scene: 'result', outcome: result.outcome, aura: String(earned.progress.aura) });
  }
}
