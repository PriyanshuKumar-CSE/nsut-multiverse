import Phaser from 'phaser';
import { Button } from '../../core/button';
import { box, shape } from '../../core/ink';
import { COLOURS, css } from '../../core/look';
import type { Stage } from '../../core/mission';
import { makeInkPicture } from '../../core/picture';
import { HUB_BAR, SCREEN } from '../../core/screen';
import { Tag } from '../../core/tag';
import { addText } from '../../core/text';
import { FULL_CONFIDENCE, goalOf, isCalled, nearby, type Day } from './logic';
import { ROOMS, STAIRS, distance, nextPlace, type Floor, type Point } from './map';
import { DEPTH } from './office-view';

const SCALE = 0.098;
/** The part of the plan that the small map shows. */
const PART = { left: 460, top: 100, width: 1660, height: 1680 } as const;
const MAP = { width: PART.width * SCALE, height: PART.height * SCALE, x: SCREEN.width - PART.width * SCALE - 20, y: 15 } as const;
const BUTTON = { x: 826, y: 484, width: 236, height: 72 } as const;
const RED = 0xb23c22;
const HURRY_SECONDS = 8;

export const ROUNDS: Record<Stage, { readonly name: string; readonly story: string; readonly where: string; readonly tag: string }> = {
  1: {
    name: 'RESUME ROUND',
    story: 'Go upstairs, get your ID card from the clerk, and be at cubicle 2 before your name is called. Walk around people who want to chat!',
    where: 'Go to cubicle 2, on the left',
    tag: 'CUBICLE 2',
  },
  2: {
    name: 'GROUP DISCUSSION',
    story: 'Walk to the conference room. Lost some Confidence? There is chai in the big empty room upstairs, if you are quick.',
    where: 'Go to the conference room',
    tag: 'CONFERENCE ROOM',
  },
  3: {
    name: 'HR ROUND',
    story: 'The corner office. Sit down, read the HR\'s mood, and pick the answer that suits it. Careful: moods change!',
    where: 'Go to the HR in the corner office',
    tag: 'CORNER OFFICE',
  },
};
/** How long the card stays up, and the last part of it, when it slides away. */
export const CARD_MS = 5200;
export const CARD_SLIDE_MS = 260;

/** Everything on the glass while walking: the bar at the top, the small map, the card and the button. */
export class Hud {
  private readonly confidence: Tag;
  private readonly floorName: Tag;
  private readonly call: Tag;
  private readonly objective: Tag;
  private readonly maps: Record<Floor, Phaser.GameObjects.Image>;
  private readonly mapBack: Phaser.GameObjects.Graphics;
  private readonly dots: Phaser.GameObjects.Graphics;
  private readonly button: Button;
  private readonly goalTag: Tag;
  private readonly news: Tag;
  private readonly card: Phaser.GameObjects.Container;
  private readonly cardWords: Record<'kicker' | 'title' | 'story', Phaser.GameObjects.Text>;

  constructor(private readonly scene: Phaser.Scene, onPress: () => void) {
    const { middle: y, height } = HUB_BAR;
    this.confidence = onGlass(new Tag(scene, 0, y, { size: 20, height, colour: COLOURS.mint }), DEPTH.cards + 200);
    this.floorName = onGlass(new Tag(scene, 0, y, { size: 18, height }));
    this.call = onGlass(new Tag(scene, 0, y, { size: 20, height }));
    this.objective = onGlass(new Tag(scene, 0, 82, { size: 16, height: 32, colour: COLOURS.mint }));
    this.mapBack = onGlass(scene.add.graphics().fillStyle(COLOURS.deep, 0.92).fillRoundedRect(MAP.x - 8, 8, MAP.width + 16, MAP.height + 14, 12));
    this.maps = { 0: this.addMap(0), 1: this.addMap(1) };
    this.dots = onGlass(scene.add.graphics(), DEPTH.glass + 2);
    this.button = onGlass(new Button(scene, { ...BUTTON, label: '', isMain: true, textSize: 24, onPress }));
    this.goalTag = onGlass(new Tag(scene, 0, 0, { size: 16, fill: COLOURS.yellow, colour: COLOURS.deep, height: 28 }), DEPTH.words + 2);
    this.news = onGlass(new Tag(scene, 380, 136, { size: 20, wrap: 560, height: 44, colour: COLOURS.cream, fill: RED }), DEPTH.cards);

    this.cardWords = {
      kicker: addText(scene, -290, -76, '', { size: 15, colour: COLOURS.mint, spacing: 3 }),
      title: addText(scene, -292, -58, '', { size: 42, colour: COLOURS.yellow, isHeading: true }),
      story: addText(scene, -290, 0, '', { size: 18, wrap: 580 }),
    };
    const back = scene.add.graphics().fillStyle(COLOURS.panelEdge).fillRoundedRect(-316, -92, 632, 190, 18).fillStyle(COLOURS.panel).fillRoundedRect(-316, -92, 632, 182, 18);
    this.card = onGlass(scene.add.container(380, 424, [back, ...Object.values(this.cardWords)]), DEPTH.cards);
  }

  private addMap(floor: Floor): Phaser.GameObjects.Image {
    const name = `tnp-minimap-${floor}`;
    makeInkPicture(this.scene, name, MAP.width * 2, MAP.height * 2, (ink) => {
      ink.scale(2 * SCALE, 2 * SCALE);
      ink.translate(-PART.left, -PART.top);
      for (const { left, top, right, bottom, flooring, floor: on } of ROOMS) {
        if (on === floor) box(ink, flooring === 'tiles' ? '#f1deb4' : css(COLOURS.panel), left + 9, top + 9, right - left - 18, bottom - top - 18, 10);
      }
      const { left, top, right, bottom } = STAIRS;
      for (let y = top; y < bottom; y += 46) shape(ink, '#b0683d', [left, y], [right, y], [right, y + 24], [left, y + 24]);
    });
    return onGlass(this.scene.add.image(MAP.x, MAP.y, name).setOrigin(0).setScale(0.5), DEPTH.glass + 1);
  }

  /** Call as each stage begins. */
  showStage(stage: Stage, isDemo: boolean): void {
    const { name, story } = ROUNDS[stage];
    this.cardWords.kicker.setText(isDemo ? 'THE LAST ROUND' : `ROUND ${stage} OF 3`);
    this.cardWords.title.setText(name);
    this.cardWords.story.setText(story);
  }

  /** `cardMs` is how long the card has been up. `news` is something that just happened, if anything. */
  draw(day: Day, ms: number, cardMs: number, news: string | undefined): void {
    const isWalking = day.phase === 'walking';
    this.confidence.say(`Confidence ${'■'.repeat(Math.max(0, day.confidence))}${'□'.repeat(FULL_CONFIDENCE - Math.max(0, day.confidence))}`);
    placeLeft(this.confidence, 12);
    this.drawTop(day, isWalking, ms);
    this.drawMap(day, isWalking, ms);
    this.drawButton(day);
    this.drawGoal(day, isWalking, ms);
    this.news.say(isWalking ? news : undefined);

    const arriving = Math.min(1, cardMs / CARD_SLIDE_MS);
    const leaving = Math.max(0, (cardMs - CARD_MS + CARD_SLIDE_MS) / CARD_SLIDE_MS);
    this.card.setVisible(isWalking && cardMs < CARD_MS).setY(424 + (1 - arriving) ** 2 * 190 + leaving ** 2 * 240);
  }

  private drawTop(day: Day, isWalking: boolean, ms: number): void {
    const { player, callMs, lastCallMs, clockMs, stage, hasCard } = day;
    this.floorName.say(isWalking ? (player.floor === 0 ? 'GROUND FLOOR' : 'FIRST FLOOR') : undefined);
    placeLeft(this.floorName, this.confidence.x + this.confidence.width / 2 + 8);
    const called = isCalled(day);
    const seconds = Math.ceil(((called ? lastCallMs : callMs) - clockMs) / 1000);
    const isLate = called || seconds <= HURRY_SECONDS;
    this.call.say(isWalking ? `${called ? 'LAST CALL!' : 'Name called in'} ${seconds} s` : undefined, isLate ? RED : COLOURS.deep);
    placeLeft(this.call, this.floorName.x + this.floorName.width / 2 + 8);
    this.call.setScale(isLate ? 1 + 0.04 * Math.max(0, Math.sin(ms / 90)) : 1);
    const upOrDown = goalOf(day).floor === player.floor ? '' : player.floor === 0 ? ': take the stairs up' : ': take the stairs down';
    this.objective.say(isWalking ? `${hasCard ? ROUNDS[stage].where : 'Get your ID card from the clerk'}${upOrDown}` : undefined);
    placeLeft(this.objective, 12);
  }

  private drawMap(day: Day, isWalking: boolean, ms: number): void {
    const { floor } = day.player;
    this.mapBack.setVisible(isWalking);
    for (const each of [0, 1] as const) this.maps[each].setVisible(isWalking && each === floor);
    this.dots.clear().setVisible(isWalking);
    if (!isWalking) return;
    const place = ({ x, y }: Point) => ({ x: MAP.x + (x - PART.left) * SCALE, y: MAP.y + (y - PART.top) * SCALE });
    const you = place(day.player);
    const goal = place(nextPlace(day.player, goalOf(day)));
    const size = 7 + Math.sin(ms / 180) * 1.5;
    // The goal is a diamond and the player is a dot, so colour isn't needed to tell them apart.
    const diamond = ([[0, -size], [size, 0], [0, size], [-size, 0]] as const).map(([x, y]) => ({ x: goal.x + x, y: goal.y + y }));
    this.dots.fillStyle(COLOURS.yellow).fillPoints(diamond, true).lineStyle(2, COLOURS.deep).strokePoints(diamond, true);
    this.dots.fillStyle(COLOURS.coral).fillCircle(you.x, you.y, 4.5).lineStyle(2, COLOURS.deep).strokeCircle(you.x, you.y, 4.5);
  }

  private drawButton(day: Day): void {
    const thing = nearby(day);
    const isReady = thing !== undefined && (thing !== 'seat' || isCalled(day));
    const wait = Math.ceil((day.callMs - day.clockMs) / 1000);
    const words = thing === 'card' ? 'Get card [Space]' : thing === 'chai' ? 'Drink chai [Space]' : isReady ? 'Enter [Space]' : `Wait ${wait} s...`;
    this.button.setVisible(thing !== undefined).setAlpha(isReady ? 1 : 0.7).setLabel(words);
  }

  /** Points at the goal, from the edge of the screen if it is far away. */
  private drawGoal(day: Day, isWalking: boolean, ms: number): void {
    const { player, stage, hasCard } = day;
    const goal = goalOf(day);
    const place = nextPlace(player, goal);
    const { scrollX, scrollY } = this.scene.cameras.main;
    const [x, y] = [place.x - scrollX, place.y - scrollY - 84];
    const [atX, atY] = [Phaser.Math.Clamp(x, 84, SCREEN.width - 84), Phaser.Math.Clamp(y, 210, 420)];
    const isAway = atX !== x || atY !== y;
    const arrow = Math.abs(x - atX) > Math.abs(y - atY) ? (x > atX ? '→' : '←') : y > atY ? '↓' : '↑';
    const words = goal.floor !== player.floor ? 'STAIRS' : hasCard ? ROUNDS[stage].tag : 'ID CARD';
    this.goalTag.say(isWalking && !day.busy && distance(place, player) > 60 ? `${words} ${isAway ? arrow : '↓'}` : undefined);
    const side = this.goalTag.width / 2 + 10; // so that long words stay on the screen
    this.goalTag.setPosition(Phaser.Math.Clamp(atX, side, SCREEN.width - side), atY + Math.sin(ms / 200) * 4);
  }
}

const placeLeft = (tag: Tag, left: number): Tag => tag.setX(left + tag.width / 2);

/** Keeps something still on the screen while the camera moves. */
export function onGlass<Thing extends Phaser.GameObjects.Container | Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>(thing: Thing, depth: number = DEPTH.glass): Thing {
  if (thing instanceof Phaser.GameObjects.Container) thing.setScrollFactor(0, 0, true);
  else thing.setScrollFactor(0);
  return thing.setDepth(depth) as Thing;
}
