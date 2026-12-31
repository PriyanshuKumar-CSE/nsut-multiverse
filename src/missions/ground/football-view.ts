import type Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { makeInkPicture } from '../../core/picture';
import type { AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { Camera, type Place } from './camera';
import { KICK_AT, SAVES_NEEDED, SHOTS, flightOf, type Football } from './football';
import { PICTURE_METRES, avatarFromBehind, personPicture } from './people';
import { HUD_DEPTH, depthOf, paintField, paintPenaltyArea, stand, thingPicture } from './scenery';
import { Scoreboard } from './scoreboard';
import { Tag } from '../../core/tag';

const VIEW = new Camera({ x: 0, y: 3.65, z: 16.6 }, { x: 0, y: 0.86, z: 6.5 }, 50);
const GOAL = { half: 3.66, top: 2.44, z: 10, back: 11.4 } as const;
const SPOT: Place = { x: 0, y: 0.16, z: -1 };
const KEEPER_Z = 9.3;
const DIVE = { seconds: 0.26, x: 1.55, lean: 74, high: 0.95, low: 0.42 } as const;
const AIM = { x: 2.55, high: 1.75, low: 0.35 } as const;

const share = (part: number) => Math.max(0, Math.min(1, part));

/** Stage 2, seen from behind the goal. */
export class FootballView {
  readonly #scene: Phaser.Scene;
  readonly #all: Phaser.GameObjects.Group;
  readonly #player: Phaser.GameObjects.Sprite;
  readonly #avatar: AvatarId;
  readonly #striker: Phaser.GameObjects.Image;
  readonly #ball: Phaser.GameObjects.Image;
  readonly #shadow: Phaser.GameObjects.Ellipse;
  readonly #score: Scoreboard;
  readonly #advice: Tag;
  /** How far the dive has gone, from 0 to 1. */
  #dived = 0;
  /** Seconds, without the pauses. */
  #clock = 0;

  constructor(scene: Phaser.Scene, player: Phaser.GameObjects.Sprite, avatar: AvatarId) {
    this.#scene = scene;
    this.#player = player;
    this.#avatar = avatar;
    this.#all = scene.add.group();
    makeInkPicture(scene, 'ground-field-football', SCREEN.width, SCREEN.height, (ink) => paintField(ink, VIEW, 14.5, paintPenaltyArea));
    this.#striker = scene.add.image(0, 0, personPicture(scene, 'red-left')).setOrigin(0.5, 70 / 78);
    this.#shadow = scene.add.ellipse(0, 0, 10, 4, 0x14300f, 0.4);
    this.#ball = scene.add.image(0, 0, thingPicture(scene, 'football'));
    this.#score = new Scoreboard(scene);
    this.#advice = new Tag(scene, SCREEN.width / 2, 48, { size: 24, height: 48 }).setDepth(HUD_DEPTH);
    this.#all.addMultiple([
      scene.add.image(0, 0, 'ground-field-football').setOrigin(0), this.#striker, this.#shadow, this.#ball, this.#drawGoal(), this.#score, this.#advice,
    ]);
  }

  destroy(): void {
    this.#all.destroy(true);
  }

  /** The posts, and a thin net between them and us. */
  #drawGoal(): Phaser.GameObjects.Graphics {
    const art = this.#scene.add.graphics().setDepth(depthOf(VIEW.see({ x: 0, y: 0, z: GOAL.z }).far) + 1);
    const line = (from: Place, to: Place) => {
      const [a, b] = [VIEW.see(from), VIEW.see(to)];
      art.lineBetween(a.x, a.y, b.x, b.y);
    };
    const { half, top, z, back } = GOAL;
    art.lineStyle(1.5, 0xffffff, 0.3);
    for (let x = -half; x <= half + 0.01; x += half / 9) line({ x, y: 0, z: back }, { x, y: top, z });
    for (let y = 0; y < top; y += top / 7) {
      const at = back + ((z - back) * y) / top;
      line({ x: -half, y, z: at }, { x: half, y, z: at });
    }
    const posts: [Place, Place][] = [
      [{ x: -half, y: 0, z }, { x: -half, y: top, z }],
      [{ x: -half, y: top, z }, { x: half, y: top, z }],
      [{ x: half, y: top, z }, { x: half, y: 0, z }],
    ];
    for (const [thick, colour] of [[13, 0x9fb0a8], [9, 0xffffff]] as const) {
      art.lineStyle(thick, colour).fillStyle(colour);
      for (const [from, to] of posts) {
        line(from, to);
        const { x, y } = VIEW.see(to);
        art.fillCircle(x, y, thick / 2);
      }
    }
    return art;
  }

  draw(football: Football, seconds: number): void {
    const { phase, age, saves, shotsTaken, aim, isHigh, dive, isSaved } = football;
    this.#clock += seconds;
    const over = shotsTaken + (phase === 'after' ? 1 : 0);
    this.#score.show('PENALTIES', `${saves} / ${SAVES_NEEDED}`, 'SAVES', Array.from({ length: SHOTS }, (_, shot) => shot < over), 'SHOTS');
    this.#advice.say(this.#adviceFor(football), phase === 'live' && age >= KICK_AT && dive === undefined ? 0x9c2f1c : COLOURS.deep);

    // The striker runs up, and then watches.
    const run = phase === 'live' ? share(age / KICK_AT) : phase === 'after' ? 1 : 0;
    const step = run > 0 && run < 1 && Math.floor(age * 9) % 2 ? 'red-right' : 'red-left';
    this.#striker.setTexture(personPicture(this.#scene, step));
    stand(this.#striker, VIEW, { x: -1.6 + run * 1.1, y: 0, z: -5.4 + run * 3.6 }, PICTURE_METRES);

    // The ball
    const flown = phase === 'live' ? share((age - KICK_AT) / flightOf(football)) : phase === 'after' ? 1 : 0;
    const past = phase === 'after' && !isSaved ? Math.min(1.2, age * 5) : 0;
    const bounced = phase === 'after' && isSaved ? Math.min(0.7, age) : 0;
    const place: Place = {
      x: aim * AIM.x * flown + aim * bounced * 3,
      y: SPOT.y + ((isHigh ? AIM.high : AIM.low) - SPOT.y) * flown - (past || bounced * 1.4) * 0.3 * (isHigh ? 1 : 0),
      z: SPOT.z + (GOAL.z - 0.5 - SPOT.z) * flown + past - bounced * 8,
    };
    stand(this.#ball, VIEW, place, 0.4).setAngle(place.z * 70);
    const { x, y, size, far } = VIEW.see({ ...place, y: 0 });
    this.#shadow.setPosition(x, y).setSize(0.4 * size, 0.13 * size).setDepth(depthOf(far) - 0.2);
    // Behind the net, once it is in the goal.
    if (past > 0) this.#ball.setDepth(depthOf(VIEW.see({ x: 0, y: 0, z: GOAL.z }).far) + 0.5);

    // The keeper
    this.#dived = dive === undefined ? 0 : Math.min(1, this.#dived + seconds / DIVE.seconds);
    const reach = Math.sin((this.#dived * Math.PI) / 2);
    const side = dive ?? 0;
    this.#player.setTexture(avatarFromBehind(this.#scene, this.#avatar, dive === undefined ? 'gloves' : 'dive'));
    const sway = dive === undefined && phase !== 'card' ? Math.sin(this.#clock * 5.3) * 0.12 : 0;
    const up = side === 0 ? (isHigh ? 0.5 : 0) : isHigh ? DIVE.high : DIVE.low;
    stand(this.#player, VIEW, { x: sway + side * DIVE.x * 0.55 * reach, y: up * reach, z: KEEPER_Z }, PICTURE_METRES).setAngle(side * DIVE.lean * reach);
  }

  #adviceFor({ phase, age, dive }: Football): string | undefined {
    if (phase === 'ready') return 'Get ready…';
    if (phase !== 'live') return undefined;
    if (dive !== undefined) return 'Committed!';
    return age < KICK_AT ? 'Watch the kick…' : 'DIVE NOW!';
  }
}
