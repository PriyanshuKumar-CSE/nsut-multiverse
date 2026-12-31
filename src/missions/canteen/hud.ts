import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { SCREEN } from '../../core/screen';
import { Tag } from '../../core/tag';
import { addText } from '../../core/text';
import { MAX_EXPIRED_TICKETS, type CanteenState } from './logic';
import { LAYER } from './pictures';

const RED = 0x9b2f22;
const HURRY_SECONDS = 10;
const BOARD = { x: 12, y: 8, width: 264, height: 48 } as const;

/** What to do next, and how it is going. */
export type Hint = { readonly words: string; readonly mood: 'plain' | 'good' | 'bad' };

/** The numbers along the top, and one line that says what to do next. */
export class Hud {
  readonly #stage: Phaser.GameObjects.Text;
  readonly #done: Phaser.GameObjects.Text;
  readonly #clock: Tag;
  readonly #score: Tag;
  readonly #hint: Tag;

  constructor(scene: Phaser.Scene) {
    const { x, y, width, height } = BOARD;
    scene.add.graphics().fillStyle(COLOURS.deep, 0.94).fillRoundedRect(x, y, width, height, 12).setDepth(LAYER.hud);
    this.#stage = addText(scene, x + 10, y + height / 2, '', { size: 15, colour: COLOURS.mint }).setOrigin(0, 0.5).setDepth(LAYER.hud);
    this.#done = addText(scene, x + width - 10, y + height / 2, '', { size: 22, colour: COLOURS.yellow }).setOrigin(1, 0.5).setDepth(LAYER.hud);
    this.#clock = new Tag(scene, SCREEN.width / 2, 32, { size: 26, height: 48 }).setDepth(LAYER.hud);
    this.#score = new Tag(scene, 0, 32, { size: 17, height: 48 }).setDepth(LAYER.hud);
    this.#hint = new Tag(scene, SCREEN.width / 2, 78, { size: 17, height: 32 }).setDepth(LAYER.hud);
  }

  draw({ stage, isDemo, stageServed, stageTarget, stageTimeLeftMs, score, expiredTickets, boss }: CanteenState, hint: Hint): void {
    this.#stage.setText(isDemo ? 'LAST SAMOSA' : `STAGE ${stage} OF 3`);
    this.#done.setText(stage === 3 ? `${boss.playerGrabs} / ${boss.grabsRequired}` : `${stageServed} / ${stageTarget} trays`);
    const seconds = Math.ceil(stageTimeLeftMs / 1000);
    this.#clock.say(`${seconds} s`, seconds <= HURRY_SECONDS ? RED : COLOURS.deep);
    this.#score.say(stage === 3 ? `${score} points` : `${score} points   •   Left hungry ${expiredTickets} / ${MAX_EXPIRED_TICKETS}`);
    this.#score.setX(SCREEN.width - 12 - this.#score.width / 2);
    this.#hint.say(hint.words, { plain: COLOURS.deep, good: 0x2f6b4a, bad: RED }[hint.mood]);
  }
}
