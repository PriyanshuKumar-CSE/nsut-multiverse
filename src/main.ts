import Phaser from 'phaser';
import { ChoosePlayerScene } from './core/choose-player-scene';
import { CollectionScene } from './core/collection-scene';
import { demoProgress } from './core/demo';
import { isDemo } from './core/game-storage';
import { GraduationScene } from './core/graduation-scene';
import { HowToPlayScene } from './core/how-to-play-scene';
import { HubScene } from './core/hub-scene';
import { COLOURS, loadFonts } from './core/look';
import { addMissionScenes, missions } from './core/missions';
import { playerProgress } from './core/player-progress';
import { RandomEventScene } from './core/random-event-scene';
import { ResultScene } from './core/result-scene';
import { SCREEN } from './core/screen';
import { TitleScene } from './core/title-scene';
import { UnderConstructionScene } from './core/under-construction-scene';

if (isDemo) playerProgress.startFrom(demoProgress(missions));

await loadFonts();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLOURS.deep,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: SCREEN.width,
    height: SCREEN.height,
  },
  render: { maxTextures: 1 }, // about twice as fast without a graphics card. Phones already draw this way
  physics: { default: 'arcade' },
  input: { activePointers: 2 }, // one finger to walk, one to press a button
  scene: [
    TitleScene,
    ChoosePlayerScene,
    HubScene,
    CollectionScene,
    UnderConstructionScene,
    HowToPlayScene,
    RandomEventScene,
    ResultScene,
    GraduationScene,
  ],
});

game.events.once(Phaser.Core.Events.READY, () => addMissionScenes(game));
