import Phaser from 'phaser';
import { saveScore } from './leaderboard';
import { addMenu } from './menu';
import { playerProgress } from './player-progress';
import { formatAuraChange } from './progress';
import { QUIZ_MS, RAID, eventAura, pickQuestion, type Interruption } from './random-events';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

export interface RandomEventData {
  event: Interruption;
  /** Carries on with the Mission. */
  onClose: () => void;
}

/** Long enough to read, and for the player to stop mashing. */
const ANNOUNCE_MS = 1500;
const OUTCOME_MS = 1500;
const BAR_WIDTH = 600;

const ANNOUNCEMENTS: Record<Interruption, [title: string, line: string]> = {
  quiz: ['SURPRISE QUIZ!', 'One question. Five seconds. No syllabus.'],
  raid: ['ATTENDANCE POLICE!', `Say "Present, sir!" ${RAID.taps} times. Tap the button or press Space.`],
};

/** A Surprise Quiz or an Attendance Police raid, shown over the paused Mission. */
export class RandomEventScene extends Phaser.Scene {
  private event!: Interruption;
  private onClose!: () => void;
  private isOver = false;

  constructor() {
    super('random-event');
  }

  create({ event, onClose }: RandomEventData): void {
    this.event = event;
    this.onClose = onClose;
    this.isOver = false;

    this.addCover(0.94);
    const [title, line] = ANNOUNCEMENTS[event];
    addCentredText(this, 70, title, 48, '#ff7a8a').setFontStyle('bold');
    const intro = addCentredText(this, 270, line, 28);
    this.time.delayedCall(ANNOUNCE_MS, () => {
      intro.destroy();
      if (event === 'quiz') this.startQuiz();
      else this.startRaid();
      showing(this, { event });
    });
  }

  private startQuiz(): void {
    const { question, answers, rightIndex } = pickQuestion(Math.random);
    addCentredText(this, 180, question, 28);
    this.startCountdown(QUIZ_MS, 'Too slow. The answer was obvious. To someone.');
    addMenu(
      this,
      answers.map((label, index) => ({
        label,
        x: SCREEN.width / 2,
        y: 300 + index * 76,
        onChoose: () => {
          if (index === rightIndex) this.end(true, 'Correct. Nobody is more surprised than you.');
          else this.end(false, `Wrong. It was "${answers[rightIndex]}".`);
        },
      })),
    );
  }

  private startRaid(): void {
    this.startCountdown(RAID.ms, 'Proxy detected.');
    this.drawOfficer(SCREEN.width / 2, 220);

    let taps = 0;
    const button = this.add
      .rectangle(SCREEN.width / 2, 400, 600, 150, 0x3b1f7a)
      .setStrokeStyle(4, 0xffd84d)
      .setInteractive({ useHandCursor: true });
    const text = addCentredText(this, 400, `Present, sir! 0/${RAID.taps}`, 38);
    const answer = () => {
      taps += 1;
      text.setText(`Present, sir! ${Math.min(taps, RAID.taps)}/${RAID.taps}`);
      if (taps >= RAID.taps) this.end(true, 'You were present. Physically.');
    };
    button.on('pointerdown', answer);
    for (const key of ['SPACE', 'ENTER']) this.input.keyboard?.addKey(key).on('down', answer);
  }

  /** The player loses if this runs out. */
  private startCountdown(ms: number, tooLate: string): void {
    const bar = this.add
      .rectangle((SCREEN.width - BAR_WIDTH) / 2, 118, BAR_WIDTH, 14, 0xffd84d)
      .setOrigin(0, 0.5);
    this.tweens.add({ targets: bar, scaleX: 0, duration: ms });
    this.time.delayedCall(ms, () => this.end(false, tooLate));
  }

  private end(won: boolean, reason: string): void {
    if (this.isOver) return;
    this.isOver = true;
    const change = eventAura(this.event, won);
    const aura = playerProgress.addAura(change);
    if (won) saveScore();

    this.addCover(1);
    const colour = won ? '#7df9c9' : '#ff7a8a';
    addCentredText(this, 230, `Aura ${formatAuraChange(change)}`, 54, colour).setFontStyle('bold');
    addCentredText(this, 310, reason, 26);
    showing(this, { event: `${this.event}:${won ? 'won' : 'lost'}`, aura: String(aura) });

    this.time.delayedCall(OUTCOME_MS, () => {
      showing(this, { event: '' });
      this.scene.stop();
      this.onClose();
    });
  }

  private addCover(alpha: number): void {
    this.add.rectangle(0, 0, SCREEN.width, SCREEN.height, 0x160c2e, alpha).setOrigin(0);
  }

  /** A plain shape until the art is drawn for the Blocks Mission. */
  private drawOfficer(x: number, y: number): void {
    const art = this.add.graphics({ x, y });
    art.fillStyle(0x8a7348).fillRect(-46, 18, 92, 62);
    art.fillStyle(0xf2b98a).fillRect(-28, -30, 56, 48);
    art.fillStyle(0x5a4a2c).fillRect(-36, -48, 72, 18).fillRect(-28, -62, 56, 16);
    art.fillStyle(0xffd84d).fillCircle(0, -50, 6).fillRect(20, 32, 14, 8);
    art.fillStyle(0x2b1a10).fillRect(-18, -18, 10, 5).fillRect(8, -18, 10, 5).fillRect(-18, -2, 36, 8);
    art.fillStyle(0xffffff).fillRect(-40, 34, 34, 40);
    art.fillStyle(0xff5a7a).fillRect(-34, 42, 22, 3).fillRect(-34, 50, 22, 3).fillRect(-34, 58, 22, 3);
  }
}
