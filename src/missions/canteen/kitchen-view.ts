import type Phaser from 'phaser';
import { Button } from '../../core/button';
import { avatarBack } from '../../core/avatar-back';
import type { AvatarId } from '../../core/player';
import { CustomerSpot } from './customer';
import type { Hint } from './hud';
import { ITEM_LABELS, ITEM_SHORT_KEYS, ITEM_TYPES, getMissingOrderItems, hasWrongTrayItem, type CanteenState, type ItemType } from './logic';
import { LAYER, STATION, WORKTOP_TOP, worktopPicture } from './pictures';
import { StationButton } from './station-button';

export type Slot = 0 | 1 | 2;
export const SLOT_X = [162, 480, 798] as const;
const COLUMN_X = [126, 362, 598, 834] as const;
const ROW_Y = [382, 480] as const;
/** The player stands to the right of the tray they are filling. */
const PLAYER = { right: 88, feet: 346, size: 2 } as const;

export interface KitchenActions {
  choose(slot: Slot): void;
  cook(item: ItemType): void;
  serve(): void;
}

/** Stages 1 and 2: three customers, seven stations and the player between them. */
export class KitchenView {
  readonly #scene: Phaser.Scene;
  readonly #player: Phaser.GameObjects.Sprite;
  readonly #spots: readonly CustomerSpot[];
  readonly #stations: readonly (readonly [ItemType, StationButton])[];
  readonly #serve: Button;
  readonly #worktop: Phaser.GameObjects.Image;
  #seconds = 0;
  #canServe?: boolean;

  constructor(scene: Phaser.Scene, player: Phaser.GameObjects.Sprite, avatar: AvatarId, state: CanteenState, actions: KitchenActions) {
    this.#scene = scene;
    this.#player = player.setTexture(avatarBack(scene, avatar, { size: PLAYER.size * 2 })).setScale(0.5).setPosition(SLOT_X[0] + PLAYER.right, PLAYER.feet).setDepth(LAYER.player).setFlipX(false);
    this.#spots = SLOT_X.map((x, slot) => new CustomerSpot(scene, slot as Slot, x, () => actions.choose(slot as Slot)));
    this.#worktop = scene.add.image(0, WORKTOP_TOP, worktopPicture(scene)).setOrigin(0).setDepth(LAYER.worktop);
    this.#stations = ITEM_TYPES.map((item, index) => {
      const button = new StationButton(scene, COLUMN_X[index % 4]!, ROW_Y[Math.floor(index / 4)]!, state.stations[item], () => actions.cook(item));
      return [item, button.setDepth(LAYER.worktop + 1)] as const;
    });
    this.#serve = new Button(scene, {
      x: COLUMN_X[3], y: ROW_Y[1], width: STATION.width, height: STATION.height,
      label: 'SERVE  (Space)', textSize: 22, isMain: true, onPress: actions.serve,
    }).setDepth(LAYER.worktop + 1);
  }

  draw(state: CanteenState, seconds: number): void {
    this.#seconds += seconds;
    const { selectedTicketSlot, tickets } = state;
    const chosen = selectedTicketSlot === null ? null : tickets[selectedTicketSlot];
    this.#spots.forEach((spot, slot) => spot.draw(tickets[slot] ?? null, slot === selectedTicketSlot, this.#seconds));

    const isWrong = chosen ? hasWrongTrayItem(chosen.order, chosen.tray) : false;
    const missing = chosen && !isWrong ? getMissingOrderItems(chosen.order, chosen.tray) : [];
    for (const [item, button] of this.#stations) button.draw(state.stations[item], missing.includes(item));
    const canServe = Boolean(chosen) && (isWrong || missing.length === 0);
    if (canServe !== this.#canServe) this.#serve.setSelected((this.#canServe = canServe)).setAlpha(canServe ? 1 : 0.7);

    // Walks to the customer who was chosen.
    const x = SLOT_X[selectedTicketSlot ?? 1] + PLAYER.right;
    const away = x - this.#player.x;
    this.#player.x += away * Math.min(1, seconds * 12);
    this.#player.y = PLAYER.feet - (Math.abs(away) > 4 ? Math.abs(Math.sin(this.#seconds * 18)) * 5 : 0);
  }

  /** The customer in this place goes away. */
  wave(slot: Slot, ticketId: number, isHappy: boolean): void {
    this.#spots[slot]?.wave(ticketId, isHappy);
  }

  destroy(): void {
    this.#scene.tweens.killTweensOf(this.#player);
    for (const spot of this.#spots) spot.destroy();
    for (const [, button] of this.#stations) button.destroy();
    this.#serve.destroy();
    this.#worktop.destroy();
  }
}

/** One line that says what to do next, for a player who has never seen this before. */
export function kitchenHint({ selectedTicketSlot, tickets, stations }: CanteenState): Hint {
  const plain = (words: string): Hint => ({ words, mood: 'plain' });
  if (tickets.every((ticket) => ticket === null)) return plain('The next customer is coming');
  const chosen = selectedTicketSlot === null ? null : tickets[selectedTicketSlot];
  if (!chosen) return plain('Choose a customer: 1, 2 or 3');
  if (hasWrongTrayItem(chosen.order, chosen.tray)) return { words: 'Wrong food! SERVE throws it away for 75 points', mood: 'bad' };
  const missing = getMissingOrderItems(chosen.order, chosen.tray);
  if (missing.length === 0) return { words: 'Tray ready. Press SERVE  (Space)', mood: 'good' };
  const named = (item: ItemType) => `${ITEM_LABELS[item]} (${ITEM_SHORT_KEYS[item]})`;
  const ready = missing.find((item) => stations[item].status === 'ready');
  if (ready) return { words: `Pick up ${named(ready)}`, mood: 'good' };
  const quick = missing.find((item) => stations[item].durationMs === 0);
  if (quick) return plain(`Add ${named(quick)}`);
  const idle = missing.find((item) => stations[item].status === 'idle');
  if (idle) return plain(`Cook ${named(idle)}`);
  return plain('Still cooking. Start food for somebody else');
}

