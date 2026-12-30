import Phaser from 'phaser';
import { attendanceOf, bestTitles } from './attendance';
import { AVATAR_ORIGIN, avatarPicture } from './avatar-art';
import { showCampusBehind } from './campus-behind';
import { currentPlayer } from './current-player';
import { FINAL_PORTAL } from './hub-map';
import { COLOURS } from './look';
import { addMenu } from './menu';
import { missions } from './missions';
import { DEFAULT_AVATAR, type AvatarId } from './player';
import { playerProgress } from './player-progress';
import { formatAura } from './progress';
import { LEFT, MAIN_BUTTON, SCREEN } from './screen';
import { showing } from './showing';
import { Pill, addHeading, addKicker, addText } from './text';

const CONFETTI = { pieces: 60, colours: [COLOURS.yellow, COLOURS.mint, COLOURS.coral, COLOURS.cream] } as const;
const GRADUATE = { x: 800, feet: 500 } as const;

/** The end of the game, behind the Final Portal. */
export class GraduationScene extends Phaser.Scene {
  constructor() {
    super('graduation');
  }

  create(): void {
    const progress = playerProgress.read();
    const { percent } = attendanceOf(missions, progress.won);
    const { nickname = 'YOU', avatar = DEFAULT_AVATAR } = currentPlayer.read() ?? {};

    showCampusBehind(this, { at: FINAL_PORTAL, on: { x: 760, y: 275 }, zoom: 1.9, isFinalPortalOpen: true, shade: 'left' });
    this.showGraduate(avatar);
    this.dropConfetti();

    addKicker(this, 40, 'FINAL PORTAL');
    addHeading(this, 70, nickname, { size: 56, fit: 500 });
    addHeading(this, 130, 'GRADUATED!', { size: 74, colour: COLOURS.yellow });
    const excuse = percent === 100 ? 'Nobody will believe this.' : 'The rest was a medical certificate.';
    addText(this, LEFT, 240, `Attendance: ${percent}%. ${excuse}`, { size: 20, wrap: 450 });
    new Pill(this, LEFT, 298, `Final Aura: ${formatAura(progress.aura)}`, { size: 22, height: 44, colour: COLOURS.mint });
    const titles = bestTitles(missions, progress, 3);
    if (titles.length > 0) {
      addText(this, LEFT, 354, `Known on campus as: ${titles.join(', ')}`, { size: 18, colour: COLOURS.yellow, wrap: 450 });
    }

    addMenu(this, [{ ...MAIN_BUTTON, label: 'Back to campus', onChoose: () => this.scene.start('hub', {}) }]);
    showing(this, { scene: 'graduation', nickname });
  }

  /** The player's Avatar, close up, throwing a cap. */
  private showGraduate(avatar: AvatarId): void {
    const graduate = this.add
      .image(GRADUATE.x, GRADUATE.feet, avatarPicture(this, avatar, { size: 5 }))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    const cap = this.add.graphics({ x: GRADUATE.x, y: graduate.y - 290 });
    cap.fillStyle(0x081a1e).fillRoundedRect(-40, 0, 80, 32, 8);
    cap.fillStyle(COLOURS.quiet).fillTriangle(-84, 0, 84, 0, 0, -31).fillTriangle(-84, 0, 84, 0, 0, 31);
    cap.lineStyle(5, COLOURS.yellow).lineBetween(0, 0, 62, 9).lineBetween(62, 9, 62, 44);
    cap.fillStyle(COLOURS.yellow).fillCircle(62, 46, 7);
    const cheer = { duration: 700, yoyo: true, repeat: -1 };
    this.tweens.add({ targets: graduate, scaleY: 1.02, ease: 'Sine.easeInOut', ...cheer });
    this.tweens.add({ targets: cap, y: cap.y - 70, angle: 14, ease: 'Quad.easeOut', ...cheer });
  }

  private dropConfetti(): void {
    for (let piece = 0; piece < CONFETTI.pieces; piece++) {
      const x = Phaser.Math.Between(SCREEN.width * 0.4, SCREEN.width);
      const paper = this.add.rectangle(x, -20, 8, 14, Phaser.Utils.Array.GetRandom([...CONFETTI.colours]));
      this.tweens.add({
        targets: paper,
        y: SCREEN.height + 20,
        angle: 720,
        duration: Phaser.Math.Between(2500, 5000),
        delay: Phaser.Math.Between(0, 3000),
        repeat: -1,
      });
    }
  }
}
