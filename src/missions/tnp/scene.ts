import Phaser from 'phaser';
import { COLOURS, css } from '../../core/look';
import { MissionScene, type Stage } from '../../core/mission';
import { SCREEN } from '../../core/screen';
import { addCentredText, addText } from '../../core/text';
import { ART_SCALE, makeArt, type HrFace } from './art';
import { Bubble } from './bubble';
import {
  FULL_CONFIDENCE,
  POINTS_NEEDED,
  answer,
  currentQuestion,
  hasMoodChanged,
  isAwake,
  isSilent,
  isStaring,
  moodNow,
  newInterview,
  phaseLimit,
  score,
  speak,
  tick,
  titleFor,
  type Interview,
} from './logic';
import { MOOD_WANTS, POINTS, SPEAKERS, TOPICS } from './questions';

const ROUNDS: Record<Stage, { name: string; hint: string }> = {
  1: { name: 'RESUME ROUND', hint: 'Stretch the truth. Boast a little, but no confessions and no huge lies.' },
  2: { name: 'GROUP DISCUSSION', hint: `Speak ONLY when everyone goes quiet. Make ${POINTS_NEEDED} points.` },
  3: { name: 'HR ROUND', hint: "Read the HR's mood, then pick the answer that suits it. Careful: moods change!" },
};

/** Behind cream text. */
const RIGHT = 0x1a7560;
const WRONG = 0xb23c22;

/** People stand behind the desk, so their pictures end just below its top edge. */
const DESK_TOP = 262;
const PEOPLE_Y = DESK_TOP + 6;
const PLATE_Y = 284;
const PANEL_TOP = 304;
const SPEAKER_X = [100, 280, 460, 640] as const;
const PLAYER_X = 850;
/** How often the people in the discussion shout something new. */
const SHOUT_MS = 1100;
/** How long the player's own words stay up, from the start of the silence. */
const PLAYER_TALKS_MS = 2500;

export class TnpScene extends MissionScene {
  private interview!: Interview;
  private topic!: string;

  // On screen all the time.
  private roundText!: Phaser.GameObjects.Text;
  private confidenceText!: Phaser.GameObjects.Text;
  private confidenceBoxes!: Phaser.GameObjects.Rectangle[];
  private timer!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private banner!: Bubble;
  private bannerTitle!: Phaser.GameObjects.Text;

  // The question rounds.
  private hr!: Phaser.GameObjects.Image;
  private hrBubble!: Bubble;
  private hrPlate!: Bubble;
  private answers!: Bubble[];

  // The group discussion.
  private speakers!: Phaser.GameObjects.Image[];
  private speakerPlates!: Bubble[];
  private speakerBubbles!: Bubble[];
  private playerBubble!: Bubble;
  private topicText!: Phaser.GameObjects.Text;
  /** Only a sign: tapping anywhere speaks. */
  private speakSign!: Bubble;

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.interview = newInterview(this.startStage, this.isDemo, Math.random);
    this.topic = Phaser.Math.RND.pick(TOPICS);

    makeArt(this);
    this.addRoom();
    this.addQuestions();
    this.addDiscussion();
    this.addHeader();
    this.addControls();

    this.stageStarted(this.interview.stage);
    this.draw();
  }

  // delta, like this.time, stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.interview.status !== 'playing') return;
    this.change(tick(this.interview, delta));
    if (this.interview.status !== 'playing') this.end();
  }

  private addControls(): void {
    ['ONE', 'TWO', 'THREE'].forEach((key, index) => {
      this.input.keyboard?.addKey(key).on('down', () => this.change(answer(this.interview, index)));
    });
    this.answers.forEach((bubble, index) => bubble.onPress(() => this.change(answer(this.interview, index))));

    // Tapping anywhere works, because the silences are short. The rules ignore it in other rounds.
    this.input.keyboard?.addKey('SPACE').on('down', () => this.change(speak(this.interview)));
    this.input.on('pointerdown', () => this.change(speak(this.interview)));
  }

  /** Every change comes through here, so the screen always matches the rules. */
  private change(next: Interview): void {
    const before = this.interview;
    this.interview = next;

    if (next.stage !== before.stage) this.stageStarted(next.stage);
    if (next.confidence < before.confidence) this.cameras.main.shake(180, 0.006);
    if (next.reply !== before.reply || hasMoodChanged(next) !== hasMoodChanged(before)) this.bounce(this.hr, ART_SCALE);
    if (next.points > before.points) this.bounce(this.playerBubble.text, 1);
    this.draw();
  }

  private bounce(thing: Phaser.GameObjects.Image | Phaser.GameObjects.Text, scale: number): void {
    this.tweens.killTweensOf(thing);
    this.tweens.add({ targets: thing, scale: { from: scale * 1.12, to: scale }, duration: 300, ease: 'Back.easeOut' });
  }

  private end(): void {
    this.finish({
      outcome: this.interview.status === 'won' ? 'win' : 'lose',
      score: score(this.interview),
      titleId: titleFor(this.interview),
      reason: this.reason(),
    });
  }

  private reason(): string {
    const { status, stage, confidence, points } = this.interview;
    if (status === 'won') return 'You got the job! Your joining date will be announced. Eventually.';
    if (stage === 1) return 'Your resume was shortlisted. For recycling.';
    if (stage === 3) return 'The HR will call you. The HR does not have your number.';
    if (confidence === 0) return 'You interrupted everyone. Then security interrupted you.';
    return `You made ${points} of ${POINTS_NEEDED} points. The panel thought you were a chair.`;
  }

  // ---- Drawing: these run every frame, and only show what the rules say. ----

  private draw(): void {
    const { stage, phase } = this.interview;
    const isDiscussion = stage === 2 && phase !== 'reacting';
    this.drawHeader();
    this.drawHr(!isDiscussion);
    this.drawAnswers();
    this.drawDiscussion(isDiscussion);
  }

  private drawHeader(): void {
    const { stage, phase, phaseMs, confidence } = this.interview;
    this.roundText.setText(`Round ${stage}: ${ROUNDS[stage].name}`);
    this.confidenceText.setText(`Confidence ${confidence}/${FULL_CONFIDENCE}`);
    this.confidenceBoxes.forEach((box, index) => box.setFillStyle(COLOURS.mint, index < confidence ? 1 : 0));

    const timeLeft = 1 - phaseMs / phaseLimit(this.interview);
    this.timer.setVisible(phase === 'asking' || phase === 'talking').setScale(Math.max(0, timeLeft), 1);
    const isIntro = phase === 'intro';
    this.banner.say(isIntro ? `\n\n${ROUNDS[stage].hint}` : undefined);
    this.bannerTitle.setVisible(isIntro).setText(ROUNDS[stage].name);
    this.hint.setText(this.hintText());
  }

  private hintText(): string {
    const { stage, phase, reply } = this.interview;
    if (phase === 'talking') return 'Press Space or tap when nobody is talking.';
    if (phase === 'asking') return `${stage === 1 ? 'Stretch the truth.' : 'Suit the mood.'} Press 1, 2 or 3, or tap.`;
    if (phase === 'reacting' && stage !== 2) return reply?.isGood ? 'Good answer!' : '-1 Confidence';
    return '';
  }

  private drawHr(isHere: boolean): void {
    const { phase, reply } = this.interview;
    this.hr.setVisible(isHere).setTexture(`tnp-hr-${this.hrFace()}`);

    const question = phase === 'asking' ? currentQuestion(this.interview)?.question : undefined;
    this.hrBubble.say(phase === 'reacting' ? reply?.line : question);
    this.hrPlate.say(isHere ? this.plateText() : undefined);
  }

  private hrFace(): HrFace {
    const { stage, phase, reply } = this.interview;
    if (phase === 'reacting') return reply?.isGood ? 'happy' : 'shocked';
    return stage === 3 && phase === 'asking' ? moodNow(this.interview) : 'neutral';
  }

  private plateText(): string {
    const { stage, phase } = this.interview;
    if (stage !== 3 || phase !== 'asking') return 'THE HR';
    const mood = moodNow(this.interview);
    return `${hasMoodChanged(this.interview) ? 'MOOD CHANGE! ' : ''}${mood.toUpperCase()}: wants ${MOOD_WANTS[mood]}`;
  }

  private drawAnswers(): void {
    const { stage, phase, reply } = this.interview;
    // They appear a moment after the question.
    const isShown = stage !== 2 && (phase === 'reacting' || (phase === 'asking' && isAwake(this.interview)));
    const options = currentQuestion(this.interview)?.answers ?? [];

    this.answers.forEach((bubble, index) => {
      bubble.say(isShown ? `${index + 1}. ${options[index]?.text}` : undefined);
      if (phase !== 'reacting') bubble.paint(COLOURS.panel);
      else if (index === reply?.chosen) bubble.paint(reply.isGood ? RIGHT : WRONG);
      else bubble.paint(COLOURS.panel, 0.35);
    });
  }

  private drawDiscussion(isShown: boolean): void {
    this.speakers.forEach((speaker, index) => {
      const shout = this.shoutOf(index);
      const bob = shout ? Math.abs(Math.sin(this.interview.phaseMs / 110 + index)) * 7 : 0;
      speaker.setVisible(isShown).setY(PEOPLE_Y - bob);
      this.speakerPlates[index]?.say(isShown ? SPEAKERS[index]?.name : undefined);
      this.speakerBubbles[index]?.say(shout);
    });
    this.playerBubble.say(this.playerWords());

    const isTalking = this.interview.phase === 'talking';
    const silent = isSilent(this.interview);
    this.topicText
      .setVisible(isTalking)
      .setText(`Topic: ${this.topic}\nPoints: ${this.interview.points} of ${POINTS_NEEDED}`);
    this.speakSign
      .say(isTalking ? (silent ? 'SILENCE! SPEAK NOW!' : 'Wait for silence...') : undefined)
      .paint(silent ? RIGHT : COLOURS.panel);
  }

  /** What one of the others is shouting, if anything. */
  private shoutOf(index: number): string | undefined {
    const { phase, phaseMs } = this.interview;
    if (phase !== 'talking' || isSilent(this.interview)) return undefined;
    if (isStaring(this.interview)) return 'EXCUSE ME?!';
    const turn = Math.floor(phaseMs / SHOUT_MS) + index;
    // One person at a time stops to breathe. That isn't a silence yet.
    if (turn % SPEAKERS.length === 0) return undefined;
    const shouts = SPEAKERS[index]?.shouts ?? [];
    return shouts[turn % shouts.length];
  }

  private playerWords(): string | undefined {
    const { phase, phaseMs, stage, points, usedSilence } = this.interview;
    if (isStaring(this.interview)) return 'Um. Sorry.';
    const justSpoke = phase === 'talking' && usedSilence !== undefined && phaseMs < usedSilence + PLAYER_TALKS_MS;
    const madeLastPoint = stage === 2 && phase === 'reacting' && points === POINTS_NEEDED;
    return justSpoke || madeLastPoint ? POINTS[points - 1] : undefined;
  }

  // ---- Setting up: these run once, in create(). Later things are drawn on top. ----

  private addRoom(): void {
    this.add.image(0, 0, 'tnp-office').setOrigin(0).setScale(ART_SCALE);
    this.hr = this.addPerson(150, 'tnp-hr-neutral');
    this.speakers = SPEAKER_X.map((x, index) => this.addPerson(x, `tnp-student-${index + 1}`));
    // Potato Mode needs to know who the player is.
    this.setPlayer(this.addPerson(PLAYER_X, 'tnp-student-0'));
    this.add.image(0, DESK_TOP, 'tnp-desk').setOrigin(0).setScale(ART_SCALE);
    this.add.rectangle(0, PANEL_TOP, SCREEN.width, SCREEN.height - PANEL_TOP, COLOURS.deep).setOrigin(0);
  }

  private addPerson(x: number, picture: string): Phaser.GameObjects.Sprite {
    return this.add.sprite(x, PEOPLE_Y, picture).setOrigin(0.5, 1).setScale(ART_SCALE);
  }

  private addQuestions(): void {
    const speech = { fill: COLOURS.cream, textColour: COLOURS.deep };
    this.hrBubble = new Bubble(this, { x: 510, y: 145, width: 450, height: 130, textSize: 24, ...speech });
    this.hrPlate = new Bubble(this, { x: 240, y: PLATE_Y, width: 460, height: 32, textSize: 18, fill: COLOURS.yellow, textColour: COLOURS.deep });
    this.answers = [350, 404, 458].map(
      (y) => new Bubble(this, { x: SCREEN.width / 2, y, width: 900, height: 48, textSize: 22, fill: COLOURS.panel }),
    );
  }

  private addDiscussion(): void {
    const speech = { y: 78, height: 44, fill: COLOURS.cream, textColour: COLOURS.deep };
    this.speakerPlates = SPEAKER_X.map(
      (x) => new Bubble(this, { x, y: PLATE_Y, width: 160, height: 28, textSize: 16, fill: COLOURS.yellow, textColour: COLOURS.deep }),
    );
    this.speakerBubbles = SPEAKER_X.map((x) => new Bubble(this, { x, width: 172, textSize: 17, ...speech }));
    this.playerBubble = new Bubble(this, { x: PLAYER_X - 5, width: 210, textSize: 16, ...speech, fill: COLOURS.mint });
    this.topicText = addCentredText(this, 348, '', 22, css(COLOURS.yellow));
    this.speakSign = new Bubble(this, {
      x: SCREEN.width / 2, y: 435, width: 620, height: 90, textSize: 38, isHeading: true, fill: COLOURS.panel,
    });
  }

  private addHeader(): void {
    this.add.rectangle(0, 0, SCREEN.width, 46, COLOURS.deep).setOrigin(0);
    this.roundText = addText(this, 16, 23, '', { size: 23, colour: COLOURS.yellow, isHeading: true }).setOrigin(0, 0.5);
    this.confidenceText = addText(this, 832, 23, '', { size: 20 }).setOrigin(1, 0.5);
    this.confidenceBoxes = Array.from({ length: FULL_CONFIDENCE }, (_, index) =>
      this.add.rectangle(858 + index * 34, 23, 26, 22, COLOURS.mint).setStrokeStyle(3, COLOURS.cream),
    );
    this.timer = this.add.rectangle(30, 314, 900, 8, COLOURS.yellow).setOrigin(0, 0.5);
    this.hint = addCentredText(this, 511, '', 20);
    this.banner = new Bubble(this, {
      x: SCREEN.width / 2, y: 420, width: 860, height: 170, textSize: 24, fill: COLOURS.panel,
    });
    this.bannerTitle = addText(this, SCREEN.width / 2, 384, '', { size: 52, colour: COLOURS.yellow, isHeading: true })
      .setOrigin(0.5)
      .setAngle(-2);
  }
}
