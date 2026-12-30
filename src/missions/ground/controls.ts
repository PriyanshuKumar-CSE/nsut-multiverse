import type Phaser from 'phaser';
import { Button } from '../../core/button';
import type { Side } from './cricket';
import { HUD_DEPTH } from './scenery';
import type { Steering } from './track';

const SIDES = [-1, 0, 1] as const;
/** The buttons for the three sides: how far each is from the middle, and its size. */
const ROW = { middle: 480, apart: 330, y: 500, width: 210, height: 54 } as const;

export type SideWords = Readonly<Record<Side, string>>;

/** Three buttons, for hitting or diving left, straight and right. */
export class SideButtons {
  readonly #buttons: Record<Side, Button>;
  #said = '';

  constructor(scene: Phaser.Scene, onSide: (side: Side) => void) {
    const [left, middle, right] = SIDES.map((side) =>
      new Button(scene, { x: ROW.middle + side * ROW.apart, y: ROW.y, width: ROW.width, height: ROW.height, label: '', textSize: 19, onPress: () => onSide(side) })
        .setDepth(HUD_DEPTH),
    ) as [Button, Button, Button];
    this.#buttons = { [-1]: left, 0: middle, 1: right };
  }

  /** `best` gets a ring around it. */
  show(words: SideWords, best?: Side): void {
    const said = `${SIDES.map((side) => words[side]).join('|')}|${best}`;
    if (said === this.#said) return;
    this.#said = said;
    for (const side of SIDES) this.#buttons[side].setLabel(words[side]).setSelected(side === best);
  }

  destroy(): void {
    for (const side of SIDES) this.#buttons[side].destroy();
  }
}

const BETWEEN_STEERING = 165;

type Hold = 'left' | 'right' | 'sprint';

/** Buttons to hold down on the track: two to steer and one to sprint. The keys work too. */
export class TrackButtons {
  readonly #scene: Phaser.Scene;
  readonly #buttons: Record<Hold, Button>;
  /** Which finger holds what. */
  readonly #fingers = new Map<number, Hold>();
  readonly #keys: Record<Hold, Phaser.Input.Keyboard.Key[]>;

  constructor(scene: Phaser.Scene) {
    this.#scene = scene;
    const button = (hold: Hold, x: number, width: number, label: string) => {
      const made: Button = new Button(scene, { x, y: 486, width, height: 76, label, textSize: 22, isMain: hold === 'sprint', onPress: () => undefined }).setDepth(HUD_DEPTH);
      return made.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.#fingers.set(pointer.id, hold));
    };
    this.#buttons = { left: button('left', 88, 136, '← LEFT'), right: button('right', 242, 136, 'RIGHT →'), sprint: button('sprint', 836, 200, 'SPRINT') };
    const keys = (...names: string[]) => names.flatMap((name) => scene.input.keyboard?.addKey(name) ?? []);
    this.#keys = { left: keys('LEFT', 'A'), right: keys('RIGHT', 'D'), sprint: keys('SPACE', 'UP', 'W') };
    scene.input.on('pointerup', this.#letGo).on('pointerupoutside', this.#letGo).on('pointermove', this.#slide);
  }

  readonly #letGo = (pointer: Phaser.Input.Pointer): void => void this.#fingers.delete(pointer.id);

  /** A finger can slide from one steering button to the other. */
  readonly #slide = ({ id, x }: Phaser.Input.Pointer): void => {
    const hold = this.#fingers.get(id);
    if (hold === 'left' || hold === 'right') this.#fingers.set(id, x < BETWEEN_STEERING ? 'left' : 'right');
  };

  read(): Steering {
    const holds = [...this.#fingers.values()];
    const isHeld = (hold: Hold) => holds.includes(hold) || this.#keys[hold].some((key) => key.isDown);
    const now = { left: isHeld('left'), right: isHeld('right'), sprint: isHeld('sprint') };
    for (const hold of ['left', 'right', 'sprint'] as const) {
      const button = this.#buttons[hold];
      if (button.getData('held') !== now[hold]) button.setData('held', now[hold]).setSelected(now[hold]);
    }
    return { side: Number(now.right) - Number(now.left), isSprinting: now.sprint };
  }

  destroy(): void {
    this.#scene.input.off('pointerup', this.#letGo).off('pointerupoutside', this.#letGo).off('pointermove', this.#slide);
    for (const button of Object.values(this.#buttons)) button.destroy();
  }
}
