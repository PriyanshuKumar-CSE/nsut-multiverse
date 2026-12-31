import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { Tag } from '../../core/tag';
import { addText } from '../../core/text';
import { ITEM_LABELS, ITEM_SHORT_KEYS, getMissingOrderItems, hasWrongTrayItem, type ItemType, type TicketState } from './logic';
import {
  BUBBLE,
  LAYER,
  SHARP_SCALE,
  STUDENTS,
  badgePicture,
  bubblePicture,
  chipPicture,
  itemPicture,
  studentPicture,
  trayPicture,
  trayRingPicture,
  type Student,
} from './pictures';

export type Expression = 'happy' | 'impatient' | 'worried' | 'cheer' | 'sad';

const INK = 0x2b1a14;

/** Draws a face for a student picture. 0, 0 is the middle of the picture. */
export function drawExpression(art: Phaser.GameObjects.Graphics, expression: Expression): void {
  const strokes = (width: number, ...lines: (readonly [number, number, number, number])[]) => {
    art.lineStyle(width, INK);
    for (const [x1, y1, x2, y2] of lines) art.lineBetween(x1, y1, x2, y2);
  };
  const smile = (y: number, size: number, isSad: boolean) => {
    const [from, to] = isSad ? [Math.PI + 0.35, -0.35] : [0.35, Math.PI - 0.35];
    art.lineStyle(2.4, INK).beginPath().arc(0, y, size, from, to).strokePath();
  };
  const eyes = (size: number) => art.fillStyle(INK).fillEllipse(-11, -13, size, size * 1.25).fillEllipse(11, -13, size, size * 1.25);
  const sweat = () => art.fillStyle(0xbfe4ee).fillTriangle(25, -30, 21, -20, 29, -20).fillCircle(25, -19, 4.2);

  art.clear();
  switch (expression) {
    case 'happy':
      eyes(5.4);
      smile(-4, 7, false);
      break;
    case 'cheer':
      for (const x of [-11, 11]) art.lineStyle(2.6, INK).beginPath().arc(x, -11, 4.6, Math.PI + 0.3, -0.3).strokePath();
      art.fillStyle(0x8f2c22).slice(0, -3, 8, 0, Math.PI).fillPath();
      break;
    case 'impatient':
      eyes(5);
      strokes(2.4, [-16, -21, -7, -18], [16, -21, 7, -18], [-6, 2, 6, 1]);
      break;
    case 'worried':
      art.fillStyle(0xffffff).fillCircle(-11, -13, 5.4).fillCircle(11, -13, 5.4);
      eyes(4.4);
      strokes(2.4, [-16, -21, -8, -24], [16, -21, 8, -24]);
      smile(6, 6, true);
      sweat();
      break;
    case 'sad':
      strokes(2.4, [-16, -13, -7, -12], [16, -13, 7, -12], [-16, -20, -8, -23], [16, -20, 8, -23]);
      smile(7, 7, true);
      break;
  }
}

const studentFor = (ticketId: number): Student => STUDENTS[ticketId % STUDENTS.length]!;

const FEET = 246;
const BUBBLE_AT = { x: 54, y: 146 } as const;
const PATIENCE = { x: -86, y: 37, width: 128, height: 9 } as const;
const ROW = 38;
const WORRIED_MS = 6_000;

interface Row {
  readonly picture: Phaser.GameObjects.Image;
  readonly name: Phaser.GameObjects.Text;
  readonly chip: Phaser.GameObjects.Image;
  readonly key: Phaser.GameObjects.Text;
}

/** One place at the counter: the customer, what they want and their tray. */
export class CustomerSpot {
  readonly #scene: Phaser.Scene;
  readonly #x: number;
  readonly #person: Phaser.GameObjects.Container;
  readonly #body: Phaser.GameObjects.Image;
  readonly #face: Phaser.GameObjects.Graphics;
  readonly #bubble: Phaser.GameObjects.Container;
  readonly #bubbleBack: Phaser.GameObjects.Image;
  readonly #rows: readonly [Row, Row];
  readonly #patience: Phaser.GameObjects.Rectangle;
  readonly #seconds: Phaser.GameObjects.Text;
  readonly #ring: Phaser.GameObjects.Image;
  readonly #tray: Phaser.GameObjects.Container;
  readonly #food: readonly Phaser.GameObjects.Image[];
  readonly #trayWords: Tag;
  readonly #touch: Phaser.GameObjects.Zone;
  #ticketId?: number;
  #expression?: Expression;
  #drawn = '';

  constructor(scene: Phaser.Scene, slot: 0 | 1 | 2, x: number, onChoose: () => void) {
    this.#scene = scene;
    this.#x = x;
    this.#body = scene.add.image(0, 0, studentPicture(scene, 1)).setScale(0.53);
    this.#face = scene.add.graphics().setScale(1.05);
    this.#person = scene.add.container(x - 100, FEET - 68, [this.#body, this.#face]).setDepth(LAYER.crowd);

    this.#bubbleBack = scene.add.image(0, 5, bubblePicture(scene, false)).setScale(SHARP_SCALE);
    this.#rows = [this.#makeRow(-24), this.#makeRow(-24 + ROW)];
    const { x: left, y: low, width, height } = PATIENCE;
    const patienceBack = scene.add.rectangle(left, low, width, height, 0xd2bf93).setOrigin(0, 0.5);
    this.#patience = scene.add.rectangle(left, low, width, height, 0xffffff).setOrigin(0, 0.5);
    this.#seconds = addText(scene, 86, 37, '', { size: 15, colour: COLOURS.deep }).setOrigin(1, 0.5);
    this.#bubble = scene.add
      .container(x + BUBBLE_AT.x, BUBBLE_AT.y, [this.#bubbleBack, ...this.#rows.flatMap(({ picture, name, chip, key }) => [picture, name, chip, key]), patienceBack, this.#patience, this.#seconds])
      .setDepth(LAYER.bubble);

    this.#ring = scene.add.image(0, -1, trayRingPicture(scene)).setScale(SHARP_SCALE);
    this.#food = [0, 1].map(() => scene.add.image(0, 0, itemPicture('chai')).setVisible(false));
    const number = addText(scene, -92, 10, String(slot + 1), { size: 20, colour: COLOURS.cream }).setOrigin(0.5);
    const badge = scene.add.image(-92, 10, badgePicture(scene)).setScale(SHARP_SCALE);
    this.#tray = scene.add.container(x - 40, 270, [this.#ring, scene.add.image(0, 1, trayPicture(scene)).setScale(0.5), badge, number.setY(8), ...this.#food]).setDepth(LAYER.onCounter);
    this.#trayWords = new Tag(scene, x - 40, 297, { size: 13 }).say(undefined).setDepth(LAYER.onCounter);
    this.#touch = scene.add.zone(x, 200, 312, 216).setInteractive({ useHandCursor: true }).on('pointerdown', onChoose);
  }

  #makeRow(y: number): Row {
    return {
      picture: this.#scene.add.image(-74, y, itemPicture('chai')),
      name: addText(this.#scene, -52, y, '', { size: 16, colour: COLOURS.deep }).setOrigin(0, 0.5),
      chip: this.#scene.add.image(78, y, chipPicture(this.#scene, false)).setScale(SHARP_SCALE),
      key: addText(this.#scene, 78, y, '', { size: 16, colour: COLOURS.deep }).setOrigin(0.5),
    };
  }

  draw(ticket: TicketState | null, isChosen: boolean, seconds: number): void {
    const isHere = ticket !== null;
    for (const part of [this.#person, this.#bubble, this.#touch]) part.setVisible(isHere);
    for (const food of this.#food) food.setVisible(false);
    this.#ring.setVisible(isHere && isChosen);
    if (!ticket) {
      this.#ticketId = undefined;
      this.#trayWords.say(undefined);
      this.#drawn = '';
      return;
    }
    if (ticket.id !== this.#ticketId) this.#welcome(ticket);

    const share = ticket.timeLeftMs / ticket.maxTimeMs;
    const isWorried = ticket.timeLeftMs < WORRIED_MS;
    this.#setExpression(isWorried ? 'worried' : share < 0.5 ? 'impatient' : 'happy');
    this.#person.setAngle(isWorried ? Math.sin(seconds * 15) * 3 : 0);

    const color = isWorried ? 0xb84336 : share < 0.5 ? 0xd97736 : 0x3f8a5c;
    this.#patience.setScale(share, 1).setFillStyle(color);
    this.#seconds.setText(`${isWorried ? '! ' : ''}${Math.ceil(ticket.timeLeftMs / 1000)} s`);
    this.#drawOrder(ticket, isChosen);
    ticket.tray.forEach((item, index) => {
      const x = ticket.order.length === 1 ? 0 : index * 54 - 27;
      this.#food[index]?.setVisible(true).setTexture(itemPicture(item)).setDisplaySize(52, 52).setPosition(x, -14);
    });
  }

  /** Only when something changed, because drawing words is slow. */
  #drawOrder({ order, tray }: TicketState, isChosen: boolean): void {
    const now = `${order}|${tray}|${isChosen}`;
    if (now === this.#drawn) return;
    this.#drawn = now;
    this.#bubbleBack.setTexture(bubblePicture(this.#scene, isChosen));
    const missing = getMissingOrderItems(order, tray);
    this.#rows.forEach(({ picture, name, chip, key }, index) => {
      const item: ItemType | undefined = order[index];
      for (const part of [picture, name, chip, key]) part.setVisible(item !== undefined);
      if (!item) return;
      const isSingle = order.length === 1;
      const y = isSingle ? -8 : index * ROW - 25;
      const isDone = !missing.includes(item);
      picture.setTexture(itemPicture(item)).setDisplaySize(isSingle ? 58 : 38, isSingle ? 58 : 38).setPosition(isSingle ? -68 : -74, y);
      name.setText(ITEM_LABELS[item]).setFontSize(isSingle && ITEM_LABELS[item].length < 11 ? 18 : 15).setPosition(isSingle ? -40 : -54, y).setAlpha(isDone ? 0.55 : 1);
      key.setText(isDone ? '✓' : ITEM_SHORT_KEYS[item]).setY(y);
      chip.setTexture(chipPicture(this.#scene, isDone)).setY(y);
    });
    const isWrong = hasWrongTrayItem(order, tray);
    this.#trayWords.say(isWrong ? '✕ Wrong food' : tray.length > 0 && missing.length === 0 ? '✓ Ready to serve' : undefined, isWrong ? 0x9b2f22 : 0x2f6b4a);
  }

  #setExpression(expression: Expression): void {
    if (expression === this.#expression) return;
    this.#expression = expression;
    drawExpression(this.#face, expression);
  }

  #welcome({ id }: TicketState): void {
    this.#ticketId = id;
    this.#body.setTexture(studentPicture(this.#scene, studentFor(id)));
    this.#scene.tweens.killTweensOf(this.#person);
    this.#person.setY(FEET + 20);
    this.#scene.tweens.add({ targets: this.#person, y: FEET - 68, duration: 260, ease: 'Back.out' });
    this.#bubble.setScale(0.6);
    this.#scene.tweens.add({ targets: this.#bubble, scale: 1, duration: 200, ease: 'Back.out' });
  }

  /** The customer goes away, happy or not. Call it with the ticket they had. */
  wave(ticketId: number, isHappy: boolean): void {
    const scene = this.#scene;
    const face = scene.add.graphics().setScale(1.05);
    drawExpression(face, isHappy ? 'cheer' : 'sad');
    const person = scene.add
      .container(this.#x - 100, FEET - 68, [scene.add.image(0, 0, studentPicture(scene, studentFor(ticketId))).setScale(0.53), face])
      .setDepth(LAYER.crowd - 1);
    scene.tweens.add({ targets: person, x: this.#x - 145, y: FEET - (isHappy ? 96 : 60), alpha: 0, duration: 620, ease: 'Sine.in', onComplete: () => person.destroy() });
  }

  destroy(): void {
    for (const part of [this.#person, this.#bubble, this.#tray, this.#trayWords, this.#touch]) {
      this.#scene.tweens.killTweensOf(part);
      part.destroy();
    }
  }
}

