import Phaser from 'phaser';
import { MissionScene, type Stage } from '../../core/mission';
import { SCREEN } from '../../core/screen';
import { addCentredText } from '../../core/text';
import { ART_SCALE, makeArt, type HrFace } from './art';
import { Bubble } from './bubble';
import {
  FULL_CONFIDENCE,
  POINTS_NEEDED,
  answer,
  hasSwung,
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
  1: { name: 'RESUME ROUND', hint: 'Stretch the truth. Do not admit it, and do not tell a huge lie.' },
  2: { name: 'GROUP DISCUSSION', hint: 'Speak ONLY when everyone goes quiet. Make 4 points.' },
  3: { name: 'HR ROUND', hint: "Read the HR's mood, then pick the answer that suits it. Careful: moods swing!" },
};

const PURPLE = 0x3b1f7a;
const DARK = 0x1d1238;
const GREEN = 0x1f8a5b;
const RED = 0xb02a48;
const YELLOW = 0xffd84d;
const WHITE = 0xffffff;
const MINT = 0x7df9c9;

/** People stand behind the desk, so their pictures end just below its top edge. */
const DESK_TOP = 262;
const PEOPLE_Y = DESK_TOP + 6;
const PLATE_Y = 284;
const PANEL_TOP = 304;
const SPEAKER_X = [100, 280, 460, 640] as const;
const PLAYER_X = 850;
/** How often the people in the discussion shout something new. */
const SHOUT_MS = 1100;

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
  private speakButton!: Bubble;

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
    this.answers.forEach(({ box }, index) => {
      box.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.change(answer(this.interview, index)));
    });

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
    if (next.reply !== before.reply || hasSwung(next) !== hasSwung(before)) this.bounce(this.hr, ART_SCALE);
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
    this.confidenceBoxes.forEach((box, index) => box.setFillStyle(MINT, index < confidence ? 1 : 0));

    const timeLeft = 1 - phaseMs / phaseLimit(this.interview);
    this.timer.setVisible(phase === 'asking' || phase === 'talking').setScale(Math.max(0, timeLeft), 1);
    this.banner.say(phase === 'intro' ? `${ROUNDS[stage].name}\n\n${ROUNDS[stage].hint}` : undefined);
    this.hint.setText(this.hintText());
  }

  private hintText(): string {
    const { stage, phase, reply, points } = this.interview;
    if (phase === 'asking') return `${stage === 1 ? 'Stretch the truth.' : 'Suit the mood.'} Press 1, 2 or 3, or tap.`;
    if (phase === 'talking') return `Points: ${points} of ${POINTS_NEEDED}`;
    if (phase === 'intro' || !reply) return '';
    if (stage === 2) return reply.isGood ? `You said: "${POINTS[POINTS_NEEDED - 1]}"` : `Points: ${points} of ${POINTS_NEEDED}`;
    return reply.isGood ? 'Good answer!' : '-1 Confidence';
  }

  private drawHr(isHere: boolean): void {
    const { stage, phase, questionIndex, plan, reply } = this.interview;
    this.hr.setVisible(isHere).setTexture(`tnp-hr-${this.hrFace()}`);

    const questions = stage === 1 ? plan.resume : plan.hr;
    const question = phase === 'asking' ? questions[questionIndex]?.question : undefined;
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
    return `${hasSwung(this.interview) ? 'MOOD SWING! ' : ''}${mood.toUpperCase()}: wants ${MOOD_WANTS[mood]}`;
  }

  private drawAnswers(): void {
    const { stage, phase, questionIndex, plan, reply } = this.interview;
    const isShown = stage !== 2 && phase !== 'intro';
    const options = (stage === 1 ? plan.resume : plan.hr)[questionIndex]?.answers ?? [];

    this.answers.forEach((bubble, index) => {
      bubble.say(isShown ? `${index + 1}. ${options[index]?.text}` : undefined);
      if (phase !== 'reacting') bubble.paint(PURPLE);
      else if (index === reply?.chosen) bubble.paint(reply.isGood ? GREEN : RED);
      else bubble.paint(PURPLE, 0.35);
    });
  }

  private drawDiscussion(isShown: boolean): void {
    const { phase, phaseMs, points, usedSilence } = this.interview;
    const isTalking = phase === 'talking';
    const silent = isSilent(this.interview);
    const staring = isStaring(this.interview);
    const shoutNumber = Math.floor(phaseMs / SHOUT_MS);

    SPEAKERS.forEach(({ name, shouts }, index) => {
      this.speakerPlates[index]?.say(isShown ? name : undefined);
      // One person at a time stops to breathe. That isn't a silence yet.
      const isBreathing = (shoutNumber + index) % SPEAKERS.length === 0;
      const shout = staring ? 'EXCUSE ME?!' : isBreathing ? undefined : shouts[(shoutNumber + index) % shouts.length];
      const words = isTalking && !silent ? shout : undefined;
      this.speakerBubbles[index]?.say(words);
      const bob = words ? Math.abs(Math.sin(phaseMs / 110 + index)) * 7 : 0;
      this.speakers[index]?.setVisible(isShown).setY(PEOPLE_Y - bob);
    });

    const justSpoke = usedSilence !== undefined && phaseMs < usedSilence + 2500;
    const words = staring ? 'Um. Sorry.' : justSpoke ? POINTS[points - 1] : undefined;
    this.playerBubble.say(isTalking ? words : undefined);

    this.topicText.setVisible(isTalking).setText(`Topic: ${this.topic}`);
    this.speakButton
      .say(isTalking ? (silent ? 'SILENCE! SPEAK NOW!' : 'Wait for silence...') : undefined)
      .paint(silent ? GREEN : PURPLE);
  }

  // ---- Setting up: these run once, in create(). Later things are drawn on top. ----

  private addRoom(): void {
    this.add.image(0, 0, 'tnp-office').setOrigin(0).setScale(ART_SCALE);
    this.hr = this.addPerson(150, 'tnp-hr-neutral');
    this.speakers = SPEAKER_X.map((x, index) => this.addPerson(x, `tnp-student-${index + 1}`));
    // Potato Mode needs to know who the player is.
    this.setPlayer(this.addPerson(PLAYER_X, 'tnp-student-0'));
    this.add.image(0, DESK_TOP, 'tnp-desk').setOrigin(0).setScale(ART_SCALE);
    this.add.rectangle(0, PANEL_TOP, SCREEN.width, SCREEN.height - PANEL_TOP, DARK).setOrigin(0);
  }

  private addPerson(x: number, picture: string): Phaser.GameObjects.Sprite {
    return this.add.sprite(x, PEOPLE_Y, picture).setOrigin(0.5, 1).setScale(ART_SCALE);
  }

  private addQuestions(): void {
    const speech = { fill: WHITE, colour: '#1d1238' };
    this.hrBubble = new Bubble(this, { x: 515, y: 145, width: 460, height: 130, size: 24, ...speech });
    this.hrPlate = new Bubble(this, { x: 240, y: PLATE_Y, width: 460, height: 32, size: 18, fill: YELLOW, colour: '#1d1238' });
    this.answers = [350, 404, 458].map(
      (y) => new Bubble(this, { x: SCREEN.width / 2, y, width: 900, height: 48, size: 22, fill: PURPLE, colour: '#ffffff' }),
    );
  }

  private addDiscussion(): void {
    const speech = { y: 78, height: 44, fill: WHITE, colour: '#1d1238' };
    this.speakerPlates = SPEAKER_X.map(
      (x) => new Bubble(this, { x, y: PLATE_Y, width: 160, height: 28, size: 16, fill: YELLOW, colour: '#1d1238' }),
    );
    this.speakerBubbles = SPEAKER_X.map((x) => new Bubble(this, { x, width: 172, size: 17, ...speech }));
    this.playerBubble = new Bubble(this, { x: PLAYER_X - 5, width: 210, size: 16, ...speech, fill: MINT });
    this.topicText = addCentredText(this, 345, '', 24, '#ffd84d');
    this.speakButton = new Bubble(this, {
      x: SCREEN.width / 2, y: 425, width: 620, height: 90, size: 32, fill: PURPLE, colour: '#ffffff',
    });
  }

  private addHeader(): void {
    const style = { fontFamily: 'monospace', fontSize: '22px' };
    this.add.rectangle(0, 0, SCREEN.width, 46, DARK).setOrigin(0);
    this.roundText = this.add.text(20, 23, '', { ...style, color: '#ffd84d' }).setOrigin(0, 0.5);
    this.confidenceText = this.add.text(830, 23, '', { ...style, color: '#ffffff' }).setOrigin(1, 0.5);
    this.confidenceBoxes = Array.from({ length: FULL_CONFIDENCE }, (_, index) =>
      this.add.rectangle(858 + index * 34, 23, 26, 22, MINT).setStrokeStyle(3, WHITE),
    );
    this.timer = this.add.rectangle(30, 314, 900, 8, YELLOW).setOrigin(0, 0.5);
    this.hint = addCentredText(this, 511, '', 20);
    this.banner = new Bubble(this, {
      x: SCREEN.width / 2, y: 420, width: 860, height: 170, size: 26, fill: PURPLE, colour: '#ffffff',
    });
  }
}
