import Phaser from 'phaser';
import { Button } from './button';
import { COLOURS } from './look';
import { addMenu } from './menu';
import { playerProgress } from './player-progress';
import { formatAuraChange } from './progress';
import { QUIZ_MS, RAID, eventAura, pickQuestion, type Interruption } from './random-events';
import { SCREEN } from './screen';
import { showing } from './showing';
import { SLANT, addCentredText, addText } from './text';

export interface RandomEventData {
  event: Interruption;
  /** Carries on with the Mission. */
  onClose: () => void;
}

/** Long enough to read, and for the player to stop mashing. */
const ANNOUNCE_MS = 1500;
const OUTCOME_MS = 1500;
const BAR = { width: 600, height: 14, y: 142 } as const;
const ANSWER = { width: 540, height: 60 } as const;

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
    this.addBanner(title);
    const intro = addCentredText(this, 280, line, 30);
    this.time.delayedCall(ANNOUNCE_MS, () => {
      intro.destroy();
      if (event === 'quiz') this.startQuiz();
      else this.startRaid();
      showing(this, { event });
    });
  }

  private startQuiz(): void {
    const { question, answers, rightIndex } = pickQuestion(Math.random);
    addCentredText(this, 206, question, 27);
    this.startCountdown(QUIZ_MS, 'Too slow. The answer was obvious. To someone.');
    addMenu(
      this,
      answers.map((label, index) => ({
        ...ANSWER,
        label,
        isMain: false, // so it doesn't look like a hint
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
    const officer = this.drawOfficer(SCREEN.width / 2, 246);

    let taps = 0;
    const words = () => `PRESENT, SIR! ${Math.min(taps, RAID.taps)}/${RAID.taps}`;
    const button = new Button(this, {
      x: SCREEN.width / 2,
      y: 424,
      width: 580,
      height: 116,
      label: words(),
      isMain: true,
      textSize: 40,
      onPress: () => answer(),
    }).useHeadingFont();
    const answer = () => {
      taps += 1;
      button.setLabel(words());
      for (const thing of [officer, button]) this.tweens.add({ targets: thing, scale: { from: 0.96, to: 1 }, duration: 120 });
      if (taps >= RAID.taps) this.end(true, 'You were present. Physically.');
    };
    for (const key of ['SPACE', 'ENTER']) this.input.keyboard?.addKey(key).on('down', answer);
  }

  /** The player loses if this runs out. */
  private startCountdown(ms: number, tooLate: string): void {
    const bar = this.add
      .rectangle((SCREEN.width - BAR.width) / 2, BAR.y, BAR.width, BAR.height, COLOURS.yellow)
      .setOrigin(0, 0.5);
    this.tweens.add({ targets: bar, scaleX: 0, duration: ms });
    this.time.delayedCall(ms, () => this.end(false, tooLate));
  }

  private end(won: boolean, reason: string): void {
    if (this.isOver) return;
    this.isOver = true;
    const change = eventAura(this.event, won);
    const aura = playerProgress.addAura(change);

    this.addCover(1);
    const colour = won ? COLOURS.mint : COLOURS.coral;
    addText(this, SCREEN.width / 2, 210, `${formatAuraChange(change)} AURA`, { size: 104, colour, isHeading: true })
      .setOrigin(0.5)
      .setAngle(SLANT);
    addCentredText(this, 334, reason, 28);
    showing(this, { event: `${this.event}:${won ? 'won' : 'lost'}`, aura: String(aura) });

    this.time.delayedCall(OUTCOME_MS, () => {
      showing(this, { event: '' });
      this.scene.stop();
      this.onClose();
    });
  }

  private addCover(alpha: number): void {
    this.add.rectangle(0, 0, SCREEN.width, SCREEN.height, COLOURS.deep, alpha).setOrigin(0);
  }

  /** Slides in from the side, like bad news. */
  private addBanner(title: string): void {
    const banner = this.add.container(SCREEN.width / 2, 74).setAngle(-2.5);
    banner.add([
      this.add.rectangle(0, 0, SCREEN.width + 140, 84, COLOURS.coral),
      addText(this, 0, 0, title, { size: 56, colour: COLOURS.deep, isHeading: true }).setOrigin(0.5),
    ]);
    this.tweens.add({ targets: banner, x: { from: -SCREEN.width / 2, to: banner.x }, duration: 260, ease: 'Back.easeOut' });
  }

  /** Somebody made up, who loves a register. Plain shapes until the art is drawn for the Blocks Mission. */
  private drawOfficer(x: number, y: number): Phaser.GameObjects.Graphics {
    const [uniform, sleeves, skin, cap, dark] = [0x9a7646, 0x7a5a32, 0xd99a6c, 0x5f4526, 0x2b1a14];
    const art = this.add.graphics({ x, y });
    art.fillStyle(uniform).fillRoundedRect(-62, 34, 124, 70, 24);
    art.fillStyle(sleeves).fillRoundedRect(-82, 44, 34, 58, 16).fillRoundedRect(48, 44, 34, 58, 16);
    art.fillStyle(skin).fillEllipse(0, 0, 82, 88);
    art.fillStyle(cap).fillEllipse(0, -40, 92, 44).fillStyle(0x3a2a18).fillRoundedRect(-46, -36, 92, 14, 7);
    art.fillStyle(COLOURS.yellow).fillCircle(0, -48, 9).fillRoundedRect(24, 52, 22, 10, 3);
    for (const side of [-1, 1]) {
      art.fillStyle(COLOURS.cream).fillCircle(side * 17, -4, 10);
      art.fillStyle(dark).fillCircle(side * 17 + 3, -3, 5).fillEllipse(side * 13, 19, 32, 13);
      art.lineStyle(6, dark).lineBetween(side * 30, -20, side * 8, -13);
    }
    art.fillStyle(COLOURS.cream).fillRoundedRect(-68, 48, 50, 56, 5);
    for (const row of [60, 71, 82]) art.fillStyle(COLOURS.coral).fillRect(-60, row, 34, 4);
    return art;
  }
}
