import Phaser from 'phaser';
import { SCREEN } from './core/screen';
import { TitleScene } from './core/title-scene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#160c2e',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: SCREEN.width,
    height: SCREEN.height,
  },
  scene: [TitleScene],
});
