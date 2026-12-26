import Phaser from 'phaser';
import { HowToPlayScene } from './core/how-to-play-scene';
import { MissionListScene } from './core/mission-list-scene';
import { addMissionScenes } from './core/missions';
import { ResultScene } from './core/result-scene';
import { SCREEN } from './core/screen';
import { TitleScene } from './core/title-scene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#160c2e',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: SCREEN.width,
    height: SCREEN.height,
  },
  scene: [TitleScene, MissionListScene, HowToPlayScene, ResultScene],
});

game.events.once(Phaser.Core.Events.READY, () => addMissionScenes(game));
