import Phaser from 'phaser';
import { showCampusBehind, viewOfBuilding } from './campus-behind';
import { DIMENSIONS } from './dimensions';
import { COLOURS } from './look';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import type { FinishedMission } from './mission-rules';
import { playMission } from './missions';
import { formatAura, formatAuraChange, type Reward } from './progress';
import { LEFT, MAIN_BUTTON, OTHER_BUTTON } from './screen';
import { showing } from './showing';
import { Pill, addHeading, addKicker, addText } from './text';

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
    const mood = won ? COLOURS.mint : COLOURS.coral;
    showCampusBehind(this, { ...viewOfBuilding(mission.id), shade: 'left' });

    addKicker(this, 32, mission.name.toUpperCase());
    addHeading(this, 62, won ? 'PASSED' : 'FAILED', { size: 98, colour: mood });
    addKicker(this, 196, earned.isNewTitle ? 'NEW TITLE' : 'TITLE');
    addText(this, LEFT, 216, result.title, { size: 32, colour: COLOURS.yellow, isHeading: true, fit: 500 });
    addText(this, LEFT, 264, result.reason, { size: 19, wrap: 460 }).setLineSpacing(2);

    const score = new Pill(this, LEFT, 340, `Score ${result.score} / 1000`);
    const aura = `Aura ${formatAuraChange(earned.auraChange)}  (now ${formatAura(earned.progress.aura)})`;
    new Pill(this, score.nextX, 340, aura, { colour: mood });
    // The sample isn't a Dimension, so it has no place in the collection.
    if (earned.isNewCard && DIMENSIONS.some(({ id }) => id === mission.id)) {
      new Pill(this, LEFT, 388, `New Character Card: ${mission.card.name}`, { colour: COLOURS.yellow });
    }

    addMenu(this, [
      { ...MAIN_BUTTON, label: 'Retry', onChoose: () => playMission(this, mission) },
      { ...OTHER_BUTTON, label: 'Leave', onChoose: () => this.scene.start('hub', { from: mission.id }) },
    ]);
    showing(this, { scene: 'result', outcome: result.outcome, aura: String(earned.progress.aura) });
  }
}
