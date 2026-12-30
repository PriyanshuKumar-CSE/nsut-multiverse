import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { currentPlayer } from '../../core/current-player';
import { COLOURS, FONTS, css } from '../../core/look';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { END_SEM_ROOM, roomById, seatNear, type Place } from './building';
import { DECOY_TIME, itemHere, watchersNow, type Heist } from './logic';
import {
  FEET, cutOut, depthAt, itemFrame, onPicture, personFrame, pictureOf, pictureOfRole, texture,
} from './pictures';
import { isBlackout, sightLine, type Watcher } from './watchers';

const FLOOR = { picture: 0, cones: 1, rings: 2 } as const;
const CONE_PARTS = 40;
const CONE = { patrolling: 0xff481b, tracking: 0xff1d00, searching: 0xffb321 } as const;
const CAMERA_CONE = 0x098aff;
const RING = { free: 0x4cffe0, taken: 0xff6148, chit: 0xffcc23, chai: 0x02c58a } as const;
/** Radians for each second, so the feet don't slide. */
const WATCHER_PACE = 6;
/** How far down the player goes on a chair, so its back hides their legs. */
const SITTING = -0.15;

/** Everything in the building: the place the player is in, the people, and what they can see. It only shows what the rules say. */
export class StageSet {
  readonly player: Phaser.GameObjects.Sprite;
  readonly #scene: Phaser.Scene;
  /** The player looks the same as in the Hub. */
  readonly #avatar: AvatarId;
  readonly #cones: Phaser.GameObjects.Graphics;
  readonly #rings: Phaser.GameObjects.Graphics;
  readonly #item: Phaser.GameObjects.Image;
  readonly #plane: Phaser.GameObjects.Image;
  readonly #watchers = new Map<string, { body: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Text }>();
  readonly #dark: Phaser.GameObjects.Rectangle;
  #pictures: Phaser.GameObjects.Image[] = [];
  #shown?: { place: Place };
  #lastX = 0;
  #time = 0;

  constructor(scene: Phaser.Scene) {
    this.#scene = scene;
    this.#avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.#cones = scene.add.graphics().setDepth(FLOOR.cones);
    this.#rings = scene.add.graphics().setDepth(FLOOR.rings);
    this.player = scene.add.sprite(0, 0, avatarPicture(scene, this.#avatar)).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.#item = scene.add.image(0, 0, texture('items'));
    this.#plane = scene.add.image(0, 0, texture('items')).setDepth(200);
    this.#dark = scene.add.rectangle(0, 0, SCREEN.width, SCREEN.height, 0x06121a, 0.5).setOrigin(0).setScrollFactor(0).setDepth(210);
  }

  draw(heist: Heist, seconds: number): void {
    const { place } = heist;
    this.#time += seconds;
    if (!this.#shown || this.#shown.place !== place) this.#changePlace(place);
    this.#drawPlayer(heist);
    this.#drawWatchers(heist);
    this.#drawRings(heist);
    this.#drawPlane(heist);
    this.#dark.setVisible(isBlackout(place, heist.age));
  }

  #changePlace(place: Place): void {
    for (const old of this.#pictures) old.destroy();
    const picture = pictureOf(place);
    cutOut(this.#scene, picture);
    const { left, top, name, cutouts, spots } = picture;
    this.#pictures = [
      this.#scene.add.image(left, top, texture(name)).setOrigin(0).setDepth(FLOOR.picture),
      ...spots.map(([z, x, y], index) => this.#scene.add.image(x, y, texture(cutouts), String(index)).setOrigin(0).setDepth(depthAt(z))),
    ];
    for (const { body, mark } of this.#watchers.values()) {
      body.destroy();
      mark.destroy();
    }
    this.#watchers.clear();
    this.#shown = { place };
  }

  /** People were drawn at the corridor's size. */
  #size(place: Place): number {
    return pictureOf(place).scale / pictureOf(undefined).scale;
  }

  #drawPlayer(heist: Heist): void {
    const { place, seat, isWalking, x: atX, z } = heist;
    const step = walkingStep(this.#time * 1000, isWalking);
    const { x, y } = onPicture(heist, place, seat && !seat.isBench ? SITTING : 0);
    this.player.setTexture(avatarPicture(this.#scene, this.#avatar, { step })).setPosition(x, y).setScale(this.#size(place)).setDepth(depthAt(z));
    if (isWalking && Math.abs(atX - this.#lastX) > 0.001) this.player.setFlipX(atX < this.#lastX);
    this.#lastX = atX;
  }

  #drawWatchers(heist: Heist): void {
    const { place } = heist;
    this.#cones.clear();
    for (const watcher of watchersNow(heist)) {
      const { body, mark } = this.#watchers.get(watcher.key) ?? this.#addWatcher(watcher);
      const { x, y } = onPicture(watcher, place);
      const isNear = this.#isOnScreen(x, y, watcher.range * pictureOf(place).scale);
      body.setVisible(isNear);
      mark.setVisible(isNear && watcher.mood !== 'patrolling');
      if (!isNear) continue;
      const isLookingAway = watcher.isOff && watcher.role !== 'CCTV';
      body
        .setPosition(x, y)
        .setScale(this.#size(place))
        .setDepth(depthAt(watcher.z))
        .setFrame(personFrame(isLookingAway ? Math.PI : watcher.angle, watcher.isMoving && !watcher.isOff ? heist.age * WATCHER_PACE : undefined));
      mark.setPosition(x, onPicture(watcher, place, 2.3).y).setText(watcher.mood === 'tracking' ? '!' : '?');
      if (!watcher.isOff) this.#drawCone(watcher, place);
    }
  }

  #addWatcher({ key, role }: Watcher) {
    const body = this.#scene.add.image(0, 0, pictureOfRole(role)).setOrigin(FEET.x, FEET.y);
    const mark = this.#scene.add
      .text(0, 0, '!', { fontFamily: FONTS.body, fontSize: '26px', color: css(COLOURS.yellow), stroke: css(COLOURS.deep), strokeThickness: 6 })
      .setOrigin(0.5, 1)
      .setDepth(205);
    const added = { body, mark };
    this.#watchers.set(key, added);
    return added;
  }

  #isOnScreen(x: number, y: number, reach: number): boolean {
    const { scrollX, scrollY, width, height } = this.#scene.cameras.main;
    return x > scrollX - reach && x < scrollX + width + reach && y > scrollY - reach && y < scrollY + height + reach;
  }

  /** Uses the same lines as the rules, so furniture hides the player exactly where it seems to. */
  #drawCone(watcher: Watcher, place: Place): void {
    const { role, mood, angle, arc, range } = watcher;
    this.#cones.fillStyle(role === 'CCTV' ? CAMERA_CONE : CONE[mood], 0.32);
    const from = onPicture(watcher, place);
    let last: { x: number; y: number } | undefined;
    for (let part = 0; part <= CONE_PARTS; part++) {
      const way = angle - arc + (2 * arc * part) / CONE_PARTS;
      const [dx, dz] = [Math.sin(way), Math.cos(way)];
      const far = sightLine(watcher, dx, dz, range, place);
      const to = onPicture({ x: watcher.x + dx * far, z: watcher.z + dz * far }, place);
      if (last) this.#cones.fillTriangle(from.x, from.y, last.x, last.y, to.x, to.y);
      last = to;
    }
  }

  #drawRings(heist: Heist): void {
    const { place } = heist;
    const { scale } = pictureOf(place);
    const ring = (x: number, y: number, size: number, colour: number) => {
      this.#rings.lineStyle(4, colour, 0.95).strokeEllipse(x, y, size * 2 * scale, size * 1.6 * scale);
    };
    this.#rings.clear();
    const item = itemHere(heist);
    this.#item.setVisible(item !== undefined);
    if (item && place !== undefined) {
      const spot = roomById(place).item;
      const { x, y } = onPicture(spot, place);
      ring(x, y, 0.78 * (1 + 0.1 * Math.sin(this.#time * 4)), RING[item]);
      const swing = Math.sin(this.#time * 2);
      this.#item
        .setPosition(x, onPicture(spot, place, 1.23 + 0.17 * Math.sin(this.#time * 4)).y)
        .setFrame(itemFrame(item, swing))
        .setScale(this.#size(place))
        .setDepth(depthAt(spot.z));
    }
    const seat = heist.seat ? undefined : seatNear(heist, place);
    this.#rings.setDepth(seat ? 190 : FLOOR.rings);
    if (!seat) return;
    const { x, y } = onPicture(seat, place, 0.86);
    ring(x, y, 0.48, seat.isTaken ? RING.taken : RING.free);
    if (seat.isTaken) this.#rings.lineBetween(x - 9, y - 7, x + 9, y + 7).lineBetween(x + 9, y - 7, x - 9, y + 7);
  }

  #drawPlane({ decoyFor, thrownFrom, place }: Heist): void {
    const flown = DECOY_TIME - decoyFor;
    const isFlying = decoyFor > 0 && flown < 1.03;
    this.#plane.setVisible(isFlying);
    if (!isFlying) return;
    const at = onPicture({ x: thrownFrom.x, z: thrownFrom.z - 2 * flown }, place, 1.3 + 1.8 * Math.sin(flown * Math.PI));
    this.#plane.setPosition(at.x + 6 * flown * pictureOf(place).scale, at.y).setFrame(itemFrame('plane', flown * 2 - 1));
  }
}

/** Where the middle of the screen should be. */
export function viewOf({ x, z, place }: Heist): { x: number; z: number; up: number } {
  const clamp = Phaser.Math.Clamp;
  if (place === undefined) return { x: clamp(x, -16.87, z > 32 ? 33.1 : 18.1), z: clamp(z, -0.36, 42.4), up: 1.18 };
  const wide = place === END_SEM_ROOM ? 4.8 : 2.4;
  return { x: clamp(x * 0.46, -wide, wide), z: clamp(z * 0.56, -4, 4), up: 1.18 };
}
