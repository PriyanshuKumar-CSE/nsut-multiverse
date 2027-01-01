import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { SCREEN } from '../../core/screen';
import { addCentredText, addText } from '../../core/text';
import { ART_SCALE, makeFaces, type HrFace } from './art';
import { Bubble } from './bubble';
import { ROUNDS } from './hud';
import { POINTS_NEEDED, currentQuestion, hasMoodChanged, isAwake, isSilent, isStaring, moodNow, phaseLimit, type Day } from './logic';
import { ROUND_PLACES } from './map';
import { DEPTH } from './office-view';
import { PEOPLE } from './people';
import { MOOD_WANTS, POINTS, SPEAKERS } from './questions';

/** Behind cream text. */
const RIGHT = 0x1a7560;
const WRONG = 0xb23c22;
/**
 * As high as the thumbstick, which has nothing to do in a round: make this view after it, to cover it.
 * Everything here is at the same height, so later things are in front, and the core's notices are in front of them all.
 */
const GLASS = 1000;
const PANEL_TOP = { questions: 292, discussion: 372 } as const;
/** How often the people in the discussion shout something new. */
const SHOUT_MS = 1100;
/** How long the player's own words stay up, from the start of the silence. */
const PLAYER_TALKS_MS = 2500;

/** What is on the screen during a round: the HR's questions, or the group discussion. */
export class RoundView {
  private readonly cover: Phaser.GameObjects.Zone;
  private readonly panels: Record<keyof typeof PANEL_TOP, Phaser.GameObjects.Rectangle>;
  private readonly name: Phaser.GameObjects.Text;
  private readonly timer: Phaser.GameObjects.Rectangle;
  private readonly hint: Phaser.GameObjects.Text;

  // The question rounds.
  private readonly hr: Phaser.GameObjects.Image;
  private readonly hrBack: Phaser.GameObjects.Graphics;
  private readonly hrBubble: Bubble;
  private readonly hrPlate: Bubble;
  private readonly answers: readonly Bubble[];

  // The group discussion. People talk over their own heads, and the rest is on the panel.
  private readonly speakerPlates: readonly Bubble[];
  private readonly speakerBubbles: readonly Bubble[];
  private readonly playerBubble: Bubble;
  private readonly topicText: Phaser.GameObjects.Text;
  /** Only a sign: tapping anywhere speaks. */
  private readonly speakSign: Bubble;

  constructor(private readonly scene: Phaser.Scene, private readonly topic: string, { onAnswer, onSpeak }: { onAnswer: (index: number) => void; onSpeak: () => void }) {
    makeFaces(scene);
    const { width, height } = SCREEN;
    const flat = <Thing extends Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text | Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>(thing: Thing): Thing =>
      thing.setScrollFactor(0).setDepth(GLASS) as Thing;

    this.cover = scene.add.zone(0, 0, width, height).setOrigin(0).setScrollFactor(0).setDepth(GLASS - 1).setInteractive().on('pointerdown', onSpeak);
    const addPanel = (top: number) => flat(scene.add.rectangle(0, top, width, height - top, COLOURS.deep).setOrigin(0));
    this.panels = { questions: addPanel(PANEL_TOP.questions), discussion: addPanel(PANEL_TOP.discussion) };
    this.name = flat(addText(scene, width - 16, 32, '', { size: 24, colour: COLOURS.yellow, isHeading: true }).setOrigin(1, 0.5).setStroke('#0b1f24', 7));
    this.timer = flat(scene.add.rectangle(30, 0, 900, 8, COLOURS.yellow).setOrigin(0, 0.5));
    this.hint = flat(addCentredText(scene, 515, '', 19));

    this.hrBack = flat(scene.add.graphics().fillStyle(COLOURS.yellow).fillRoundedRect(20, 72, 214, 208, 18).fillStyle(0x8fc4c4).fillRoundedRect(25, 77, 204, 198, 14));
    this.hr = flat(scene.add.image(127, 275, 'tnp-hr-neutral').setOrigin(0.5, 1).setScale(ART_SCALE * 0.88));
    const speech = { fill: COLOURS.cream, textColour: COLOURS.deep };
    this.hrBubble = new Bubble(scene, { x: 590, y: 232, width: 680, height: 84, textSize: 24, ...speech }).onGlass(GLASS);
    this.hrPlate = new Bubble(scene, { x: 448, y: 170, width: 396, height: 32, textSize: 17, fill: COLOURS.yellow, textColour: COLOURS.deep }).onGlass(GLASS);
    this.answers = [348, 404, 460].map((y, index) =>
      new Bubble(scene, { x: width / 2, y, width: 900, height: 50, textSize: 22, fill: COLOURS.panel }).onGlass(GLASS).onPress(() => onAnswer(index)),
    );

    const seats = PEOPLE.filter(({ speaker }) => speaker !== undefined);
    this.speakerBubbles = seats.map(({ x, y }) => new Bubble(scene, { x, y: y - 92, width: 134, height: 38, textSize: 16, ...speech }).inFront(DEPTH.words));
    this.speakerPlates = seats.map(({ x }) => new Bubble(scene, { x, y: 334, width: 126, height: 24, textSize: 14, fill: COLOURS.yellow, textColour: COLOURS.deep }).inFront(DEPTH.words));
    const { seat } = ROUND_PLACES[2];
    this.playerBubble = new Bubble(scene, { x: seat.x + 10, y: seat.y - 104, width: 170, height: 58, textSize: 16, ...speech, fill: COLOURS.mint }).inFront(DEPTH.words + 1);
    this.topicText = flat(addCentredText(scene, 402, '', 21, COLOURS.yellow));
    this.speakSign = new Bubble(scene, { x: width / 2, y: 458, width: 620, height: 74, textSize: 34, isHeading: true, fill: COLOURS.panel }).onGlass(GLASS);
  }

  /** Makes the HR jump a little: an answer, or a new mood. */
  bounceHr(): void {
    const scale = ART_SCALE * 0.88;
    this.scene.tweens.killTweensOf(this.hr);
    this.scene.tweens.add({ targets: this.hr, scale: { from: scale * 1.1, to: scale }, duration: 300, ease: 'Back.easeOut' });
  }

  draw(day: Day): void {
    const { stage, phase, phaseMs } = day;
    const isHere = phase !== 'walking';
    const isDiscussion = isHere && stage === 2;
    const isQuestions = isHere && stage !== 2;
    this.cover.setVisible(isHere);
    if (this.cover.input) this.cover.input.enabled = isHere;
    this.panels.questions.setVisible(isQuestions);
    this.panels.discussion.setVisible(isDiscussion);
    this.name.setVisible(isHere).setText(ROUNDS[stage].name);
    this.timer
      .setVisible(phase === 'asking' || phase === 'talking')
      .setY(isDiscussion ? PANEL_TOP.discussion + 6 : PANEL_TOP.questions + 12)
      .setScale(Math.max(0, 1 - phaseMs / phaseLimit(day)));
    this.hint.setVisible(isHere).setText(hintFor(day));
    this.drawHr(day, isQuestions);
    this.drawAnswers(day, isQuestions);
    this.drawDiscussion(day, isDiscussion);
  }

  private drawHr(day: Day, isShown: boolean): void {
    const { phase, reply } = day;
    this.hrBack.setVisible(isShown);
    this.hr.setVisible(isShown).setTexture(`tnp-hr-${faceOf(day)}`);
    this.hrBubble.say(isShown ? (phase === 'reacting' ? reply?.line : currentQuestion(day)?.question) : undefined);
    this.hrPlate.say(isShown ? plateFor(day) : undefined);
  }

  private drawAnswers(day: Day, isQuestions: boolean): void {
    const { phase, reply } = day;
    // They appear a moment after the question.
    const isShown = isQuestions && (phase === 'reacting' || isAwake(day));
    const options = currentQuestion(day)?.answers ?? [];
    this.answers.forEach((bubble, index) => {
      bubble.say(isShown ? `${index + 1}. ${options[index]?.text}` : undefined);
      if (phase !== 'reacting') bubble.paint(COLOURS.panel);
      else if (index === reply?.chosen) bubble.paint(reply.isGood ? RIGHT : WRONG);
      else bubble.paint(COLOURS.panel, 0.35);
    });
  }

  private drawDiscussion(day: Day, isShown: boolean): void {
    const isTalking = day.phase === 'talking';
    this.speakerPlates.forEach((plate, index) => plate.say(isShown ? SPEAKERS[index]?.name : undefined));
    this.speakerBubbles.forEach((bubble, index) => bubble.say(shoutOf(day, index)));
    this.playerBubble.say(playerWords(day));
    this.topicText.setVisible(isShown).setText(`Topic: ${this.topic}    Points: ${day.points} of ${POINTS_NEEDED}`);
    const isQuiet = isSilent(day);
    const result = isShown ? day.reply?.line : undefined;
    this.speakSign.text.setFontSize(isTalking ? 34 : 24);
    this.speakSign
      .say(isTalking ? (isQuiet ? 'SILENCE! SPEAK NOW!' : 'Wait for silence...') : result)
      .paint(isTalking ? (isQuiet ? RIGHT : COLOURS.panel) : day.reply?.isGood ? RIGHT : WRONG);
  }
}

function hintFor({ stage, phase, reply }: Day): string {
  if (phase === 'talking') return 'Press Space or tap ONLY when nobody is talking. Interrupting costs 1 Confidence.';
  if (phase === 'asking') return `${stage === 1 ? 'Stretch the truth: boast a little, but no confessions and no huge lies.' : 'Suit the mood.'} Press 1, 2 or 3, or tap.`;
  if (phase === 'reacting' && stage !== 2) return reply?.isGood ? 'Good answer!' : '-1 Confidence';
  return '';
}

function faceOf(day: Day): HrFace {
  if (day.phase === 'reacting') return day.reply?.isGood ? 'happy' : 'shocked';
  return day.stage === 3 && day.phase === 'asking' ? moodNow(day) : 'neutral';
}

function plateFor(day: Day): string {
  if (day.stage !== 3 || day.phase !== 'asking') return 'THE HR';
  const mood = moodNow(day);
  return `${hasMoodChanged(day) ? 'MOOD CHANGE! ' : ''}${mood.toUpperCase()}: wants ${MOOD_WANTS[mood]}`;
}

/** What one of the others is shouting, if anything. */
export function shoutOf(day: Day, index: number): string | undefined {
  if (day.phase !== 'talking' || isSilent(day)) return undefined;
  if (isStaring(day)) return 'EXCUSE ME?!';
  const turn = Math.floor(day.phaseMs / SHOUT_MS) + index;
  // One person at a time stops to breathe. That isn't a silence yet.
  if (turn % SPEAKERS.length === 0) return undefined;
  const shouts = SPEAKERS[index]?.shouts ?? [];
  return shouts[turn % shouts.length];
}

function playerWords(day: Day): string | undefined {
  const { phase, phaseMs, stage, points, usedSilence } = day;
  if (isStaring(day)) return 'Um. Sorry.';
  const hasFinished = points === POINTS_NEEDED;
  const justSpoke = phase === 'talking' && usedSilence !== undefined && phaseMs < usedSilence + PLAYER_TALKS_MS;
  const madeLastPoint = stage === 2 && phase === 'reacting' && hasFinished;
  return justSpoke || madeLastPoint ? (hasFinished ? POINTS.at(-1) : POINTS[points - 1]) : undefined;
}
