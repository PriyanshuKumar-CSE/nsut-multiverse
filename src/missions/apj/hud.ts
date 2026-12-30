import Phaser from 'phaser';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import { makeInkPicture } from '../../core/picture';
import { PLAYER_BUTTON, SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { BUS_STOP, distance, doorOf, nextCorner, roomById, wayOutOf, type Spot } from './building';
import {
  LIVES, NO_EXCUSES_AT, actionHere, chitsNeeded, itemHere, nextChit, seatHere, type Action, type Heist,
} from './logic';
import { onPicture } from './pictures';
import { Tag } from './tag';
import { isBlackout } from './watchers';

/** The thumbstick is at 1000. */
const DEPTH = { glow: 300, tags: 310, bars: 900 } as const;
const HURRY = 25;
const CORAL = 0xb23c22;

interface HudActions {
  onAct: () => void;
  onSit: () => void;
  onThrow: () => void;
  onMap: () => void;
}

/** Everything on the glass: the bars at the top and bottom, and the tags that follow things in the building. */
export class Hud {
  readonly #scene: Phaser.Scene;
  readonly #lives: Tag;
  readonly #chits: Tag;
  readonly #time: Tag;
  readonly #hint: Tag;
  readonly #chat: Tag;
  readonly #you: Tag;
  readonly #goal: Tag;
  readonly #alarm: Phaser.GameObjects.Graphics;
  readonly #glow: Phaser.GameObjects.Image;
  readonly #mood: Phaser.GameObjects.Container;
  readonly #stance: Phaser.GameObjects.Text;
  readonly #doubt: Phaser.GameObjects.Text;
  readonly #meter: Phaser.GameObjects.Rectangle;
  readonly #chance: Phaser.GameObjects.Text;
  readonly #act: Button;
  readonly #sit: Button;
  readonly #plane: Button;

  constructor(scene: Phaser.Scene, { onAct, onSit, onThrow, onMap }: HudActions) {
    this.#scene = scene;
    const onGlass = <Thing extends Phaser.GameObjects.Container | Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>(thing: Thing, depth: number = DEPTH.bars) =>
      thing.setScrollFactor(0, 0, true).setDepth(depth) as Thing;
    const { y, height } = PLAYER_BUTTON;

    this.#glow = onGlass(scene.add.image(0, 0, paintGlow(scene)).setOrigin(0), DEPTH.glow);
    this.#lives = onGlass(new Tag(scene, 88, y, { size: 18, height }));
    this.#chits = onGlass(new Tag(scene, 390, y, { size: 18, height }));
    this.#time = onGlass(new Tag(scene, 742, y, { size: 23, height }));
    this.#hint = onGlass(new Tag(scene, SCREEN.width / 2, 442, { size: 16 }));
    this.#chat = onGlass(new Tag(scene, 384, 498, { size: 16, wrap: 350, height: 48 }));
    this.#you = onGlass(new Tag(scene, 0, 0, { size: 14, fill: COLOURS.mint, colour: COLOURS.deep }), DEPTH.tags);
    this.#goal = onGlass(new Tag(scene, 0, 0, { size: 14, fill: COLOURS.yellow, colour: COLOURS.deep }), DEPTH.tags);
    this.#alarm = onGlass(scene.add.graphics(), DEPTH.tags);

    this.#stance = addText(scene, 12, 6, '', { size: 14, colour: COLOURS.mint, spacing: 1 });
    this.#doubt = addText(scene, 12, 26, '', { size: 17 });
    this.#meter = scene.add.rectangle(16, 57, 1, 9, COLOURS.yellow).setOrigin(0, 0.5);
    this.#chance = addText(scene, 12, 65, '', { size: 14, colour: 0xeddcbc });
    const back = scene.add
      .graphics()
      .fillStyle(COLOURS.deep, 0.95)
      .fillRoundedRect(0, 0, 190, 92, 11)
      .fillStyle(0xffffff, 0.15)
      .fillRoundedRect(16, 52, 158, 9, 4);
    const limit = scene.add.rectangle(16 + 158 * (NO_EXCUSES_AT / 100), 57, 2, 15, 0xffffff);
    this.#mood = onGlass(scene.add.container(12, 70, [back, this.#stance, this.#doubt, this.#meter, limit, this.#chance]));

    const button = { y: 500, height: 48 } as const;
    this.#act = onGlass(new Button(scene, { ...button, x: 844, width: 208, label: '', isMain: true, textSize: 18, onPress: onAct }));
    this.#sit = onGlass(new Button(scene, { ...button, x: 844, y: 440, width: 208, label: '', isMain: true, textSize: 18, onPress: onSit }));
    this.#plane = onGlass(new Button(scene, { ...button, x: 651, width: 162, label: '', textSize: 16, onPress: onThrow }));
    onGlass(new Button(scene, { ...PLAYER_BUTTON, label: 'Map [M]', textSize: 19, onPress: onMap }));
  }

  draw(heist: Heist): void {
    this.#drawTop(heist);
    this.#drawMood(heist);
    this.#drawButtons(heist);
    this.#drawWords(heist);
    this.#drawTags(heist);
    this.#glow.setVisible(heist.seenBy !== undefined);
  }

  #drawTop(heist: Heist): void {
    const { place, guardCatches, classStrikes, stage, chits, timeLeft, oneStageOnly } = heist;
    const lost = place === undefined ? guardCatches : classStrikes;
    this.#lives.say(`${place === undefined ? 'Guards' : 'Class'} ${'♥'.repeat(LIVES - lost)}${'♡'.repeat(lost)}`);
    const needed = chitsNeeded(heist);
    const bag = needed.map((room) => (chits.includes(room) ? `✓${roomById(room).chit!.letter}` : `APJ ${room}`)).join('  ');
    this.#chits.say(`${oneStageOnly ? '' : `Stage ${stage}   `}Chits ${chits.length}/${needed.length}   ${bag}`);
    const seconds = Math.ceil(timeLeft);
    this.#time.say(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}${timeLeft < HURRY ? ' !' : ''}`, timeLeft < HURRY ? CORAL : COLOURS.deep);
  }

  #drawMood(heist: Heist): void {
    const { place, doubt, seat, seenBy, memories, decoyFor, excusedIn, age } = heist;
    this.#mood.setVisible(place !== undefined);
    if (place === undefined) return;
    const isSearched = Object.values(memories).some(({ lostFor }) => lostFor > 0);
    this.#stance.setText(
      seat ? 'BLENDING IN'
      : seenBy ? `${seenBy.toUpperCase()} SEES YOU`
      : isSearched ? 'SEARCHING'
      : decoyFor > 0 ? 'DISTRACTED'
      : isBlackout(place, age) ? 'BLACKOUT'
      : 'ON PATROL',
    );
    this.#doubt.setText(`Doubt ${Math.floor(doubt)}%`);
    this.#meter.setSize(Math.max(1, 1.58 * doubt), 9).setFillStyle(doubt >= NO_EXCUSES_AT ? 0xff754a : COLOURS.yellow);
    this.#chance.setText(
      excusedIn.includes(place) ? 'Excuse already used'
      : doubt >= NO_EXCUSES_AT ? `No excuses at ${NO_EXCUSES_AT}%`
      : `Excuses work below ${NO_EXCUSES_AT}%`,
    );
  }

  #drawButtons(heist: Heist): void {
    const action = actionHere(heist);
    const seat = seatHere(heist);
    const isAboutSeat = action === undefined || action.kind === 'sit' || action.kind === 'stand';
    this.#sit.setVisible(seat !== undefined || heist.seat !== undefined).setAlpha(seat?.isTaken ? 0.6 : 1).setY(isAboutSeat ? 500 : 440);
    setLabel(this.#sit, heist.seat ? 'Stand [F]' : seat?.isTaken ? 'Seat taken' : 'Sit [F]');
    this.#act.setVisible(!(isAboutSeat && this.#sit.visible)).setAlpha(action ? 1 : 0.6);
    setLabel(this.#act, action ? `${wordsFor(action)} [E]` : 'Interact [E]');
    setLabel(this.#plane, heist.decoyFor > 0 ? `Plane ${heist.decoyFor.toFixed(1)} s` : `Plane ×${heist.planes} [Space]`);
  }

  #drawWords(heist: Heist): void {
    const { place, seat, seenBy, memories, messageFor, message } = heist;
    const action = actionHere(heist);
    this.#hint.say(
      seat ? 'Hidden. Press F to stand'
      : action ? wordsFor(action)
      : place === undefined ? 'Follow the yellow sign'
      : nextStop(heist).label === 'WAY OUT' ? 'The way out is at the bottom'
      : 'Press F at an empty chair to hide',
    );
    const isSearched = Object.values(memories).some(({ lostFor }) => lostFor > 0);
    this.#chat.say(
      seenBy ? 'Spotted! Get out of the cone, sit down or throw a plane.'
      : messageFor > 0 ? message
      : seat ? 'Stay seated to cool off. The clock is still running.'
      : isSearched ? 'Wait. They’re watching the last place they saw you.'
      : place === undefined ? 'Stay out of the red cones. The passages join the rows.'
      : roomById(place).tip,
    );
  }

  #drawTags(heist: Heist): void {
    const { seat, seenBy, safeFor, alarm, place } = heist;
    const head = this.#onScreen(heist, heist, 2.4);
    this.#you.say(seat ? 'SEATED' : seenBy ? `${seenBy} !` : safeFor > 0 ? 'SAFE' : 'YOU', seenBy ? 0xff8056 : COLOURS.mint);
    this.#you.setPosition(head.x, head.y - 12);
    this.#alarm.clear().setPosition(head.x, head.y + 6);
    if (alarm > 0) this.#alarm.fillStyle(0x412928).fillRoundedRect(-36, -4, 72, 9, 4).fillStyle(0xff6642).fillRoundedRect(-36, -4, Math.max(8, 72 * alarm), 9, 4);

    const { spot, label, up } = nextStop(heist);
    const corner = place === undefined ? nextCorner(heist, spot) : undefined;
    const to = corner ?? spot;
    const { x, y } = this.#onScreen(heist, to, corner ? 0.7 : up);
    const [atX, atY] = [Phaser.Math.Clamp(x, 70, SCREEN.width - 70), Phaser.Math.Clamp(y, 100, 420)];
    this.#goal.say(distance(heist, to) < 2 ? undefined : `${label} ${arrowTo(heist, to)}`).setPosition(atX, atY);
  }

  #onScreen({ place }: Heist, spot: Spot, up: number): { x: number; y: number } {
    const { x, y } = onPicture(spot, place, up);
    const { scrollX, scrollY } = this.#scene.cameras.main;
    return { x: x - scrollX, y: y - scrollY };
  }
}

/** Buttons draw their words again each time, so only when they change. */
const shown = new WeakMap<Button, string>();
function setLabel(button: Button, label: string): void {
  if (shown.get(button) === label) return;
  shown.set(button, label);
  button.setLabel(label);
}

function wordsFor(action: Action): string {
  switch (action.kind) {
    case 'enter': return `Enter APJ ${action.room}`;
    case 'leave': return 'Leave classroom';
    case 'chit': return 'Grab the chit';
    case 'chai': return 'Drink chai, +8 s';
    case 'bus': return 'Catch the bus';
    case 'sit': return 'Sit down';
    case 'stand': return 'Stand up';
  }
}

/** Where the player should go now. */
function nextStop(heist: Heist): { spot: Spot; label: string; up: number } {
  const { place } = heist;
  if (place === undefined) {
    const room = nextChit(heist);
    return room === undefined ? { spot: BUS_STOP, label: 'BUS', up: 0.7 } : { spot: doorOf(room), label: `APJ ${room}`, up: 0.7 };
  }
  const item = itemHere(heist);
  if (!item) return { spot: wayOutOf(place), label: 'WAY OUT', up: 0.55 };
  return { spot: roomById(place).item, label: item === 'chit' ? 'CHIT' : 'CHAI +8 s', up: 2.6 };
}

function arrowTo(from: Spot, to: Spot): string {
  const [x, z] = [to.x - from.x, to.z - from.z];
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? '→' : '←';
  return z > 0 ? '↓' : '↑';
}

/** Red edges, for when someone sees the player. */
function paintGlow(scene: Phaser.Scene): string {
  const { width, height } = SCREEN;
  makeInkPicture(scene, 'apj-glow', width, height, (ink) => {
    for (const [x0, y0, x1, y1] of [[0, 0, 90, 0], [width, 0, width - 90, 0], [0, 0, 0, 90], [0, height, 0, height - 90]] as const) {
      const fade = ink.createLinearGradient(x0, y0, x1, y1);
      fade.addColorStop(0, 'rgba(255,74,37,.6)');
      fade.addColorStop(1, 'rgba(255,74,37,0)');
      ink.fillStyle = fade;
      ink.fillRect(0, 0, width, height);
    }
  });
  return 'apj-glow';
}
