import { COLOURS, css } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { SCREEN } from '../../core/screen';
import { addCentredText } from '../../core/text';
import { newLecture, pinch, score, tick, type Lecture } from './logic';

const TOPICS = { 1: 'Introduction', 2: 'The proof', 3: 'One last slide (of 94)' } as const;
const BAR_WIDTH = 600;

export class SampleScene extends MissionScene {
  private lecture!: Lecture;
  private stageText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private face!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Rectangle;

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.lecture = newLecture(this.startStage, this.isDemo);

    this.stageText = addCentredText(this, 70, '', 32, css(COLOURS.yellow));
    this.timeText = addCentredText(this, 120, '', 24);
    this.face = addCentredText(this, 260, '', 72);
    this.add.rectangle(SCREEN.width / 2, 390, BAR_WIDTH + 12, 52).setStrokeStyle(4, COLOURS.cream);
    this.bar = this.add
      .rectangle((SCREEN.width - BAR_WIDTH) / 2, 390, BAR_WIDTH, 40, COLOURS.mint)
      .setOrigin(0, 0.5);
    addCentredText(this, 470, 'Tap anywhere or press Space', 24);

    // A Key object ignores the repeats sent while the key is held down.
    this.input.keyboard?.addKey('SPACE').on('down', () => this.pinchSelf());
    this.input.on('pointerdown', () => this.pinchSelf());

    this.showStage();
    this.draw();
  }

  // delta, like this.time, stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.lecture.status !== 'playing') return;

    const stageBefore = this.lecture.stage;
    this.lecture = tick(this.lecture, delta);
    if (this.lecture.stage !== stageBefore) this.showStage();
    this.draw();

    if (this.lecture.status === 'won') {
      this.finish({
        outcome: 'win',
        score: score(this.lecture),
        titleId: 'won',
        reason: 'You stayed awake for the whole lecture. Nobody believes you.',
      });
    } else if (this.lecture.status === 'lost') {
      this.finish({
        outcome: 'lose',
        score: score(this.lecture),
        titleId: 'asleep',
        reason: 'You fell asleep. You were also snoring.',
      });
    }
  }

  private pinchSelf(): void {
    this.lecture = pinch(this.lecture);
  }

  private showStage(): void {
    const { stage } = this.lecture;
    this.stageText.setText(`Stage ${stage}: ${TOPICS[stage]}`);
    this.stageStarted(stage);
  }

  private draw(): void {
    const { energy, timeLeft } = this.lecture;
    this.timeText.setText(`Bell in ${Math.ceil(timeLeft / 1000)}`);
    this.face.setText(energy > 60 ? '(O_O)' : energy > 25 ? '(-_O)' : '(-_-) zzz');
    this.bar.setScale(energy / 100, 1);
  }
}
