import Phaser from 'phaser';
import { attendanceOf, bestTitles } from './attendance';
import { currentPlayer } from './current-player';
import { addMenu } from './menu';
import { missions } from './missions';
import { playerProgress } from './player-progress';
import { formatAura } from './progress';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

const CONFETTI = { pieces: 60, colours: [0xffd84d, 0x7df9c9, 0xff5a7a, 0x5ac8ff, 0xd58aff] } as const;

/** The end of the game, behind the Final Portal. */
export class GraduationScene extends Phaser.Scene {
  constructor() {
    super('graduation');
  }

  create(): void {
    const progress = playerProgress.read();
    const { percent } = attendanceOf(missions, progress.won);

    const nickname = currentPlayer.read()?.nickname ?? 'YOU';

    this.dropConfetti();
    this.throwCap();
    addCentredText(this, 160, `${nickname} GRADUATED!`, 54, '#ffd84d').setFontStyle('bold');
    const excuse = percent === 100 ? 'Nobody will believe this.' : 'The rest was a medical certificate.';
    addCentredText(this, 215, `Attendance: ${percent}%. ${excuse}`, 22);
    addCentredText(this, 265, `Final Aura: ${formatAura(progress.aura)}`, 32, '#7df9c9');

    const titles = bestTitles(missions, progress, 3);
    if (titles.length > 0) {
      addCentredText(this, 315, 'Known on campus as', 20);
      addCentredText(this, 345, titles.join('\n'), 24, '#ffd84d').setOrigin(0.5, 0);
    }

    addMenu(this, [
      {
        label: 'Back to campus',
        x: SCREEN.width / 2,
        y: 485,
        onChoose: () => this.scene.start('hub', {}),
      },
    ]);
    showing(this, { scene: 'graduation', nickname });
  }

  private throwCap(): void {
    const cap = this.add.graphics({ x: SCREEN.width / 2, y: 90 });
    cap.fillStyle(0x3b1f7a).fillRect(-26, 0, 52, 22);
    cap.fillStyle(0x5a35ad).fillTriangle(-56, 0, 56, 0, 0, -24).fillTriangle(-56, 0, 56, 0, 0, 24);
    cap.lineStyle(3, 0xffd84d).lineBetween(0, 0, 44, 6).lineBetween(44, 6, 44, 30);
    this.tweens.add({ targets: cap, y: 60, angle: 8, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private dropConfetti(): void {
    for (let piece = 0; piece < CONFETTI.pieces; piece++) {
      const paper = this.add.rectangle(
        Phaser.Math.Between(0, SCREEN.width),
        -20,
        8,
        14,
        Phaser.Utils.Array.GetRandom([...CONFETTI.colours]),
      );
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
