import type Phaser from 'phaser';
import { walkingStep } from '../../core/avatar-art';
import { COLOURS } from '../../core/look';
import type { AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { Camera, type Place } from './camera';
import { PICTURE_METRES, avatarFromBehind, personPicture } from './people';
import { HUD_DEPTH, depthOf, horizonPicture, stand, thingPicture } from './scenery';
import { Tag } from '../../core/tag';
import { COINS_NEEDED, LAP, STRETCH, TRACK, isOnGrass, type Track } from './track';

const CAMERA = { behind: 5.2, up: 3.3, ahead: 6, lookAt: 0.6, angle: 54 } as const;
const COLOUR = { track: 0xc9603f, line: 0xfff0d8, edge: 0xe9dcc0 } as const;
const LANES = [35, 37.24, 39.48, 41.72, 43.96] as const;
/** Things further than this are too small to matter. */
const FURTHEST = 75;
const NEAREST = 0.9;
const TREES = Array.from({ length: 46 }, (_, index) => ({ lap: (index * LAP) / 46, lane: 49 + ((index * 7) % 5) * 1.7 }));
const MAP = { x: 72, y: 170, across: 44, down: 33 } as const;
const LATE = 8;

const onTrack = (lap: number, lane: number, y = 0): Place => ({ x: lane * Math.cos(lap), y, z: -STRETCH * lane * Math.sin(lap) });

/** Follows close behind the runner. */
function cameraFor({ lap, lane }: Track): Camera {
  const { x, z } = onTrack(lap, lane);
  const [dx, dz] = [-Math.sin(lap), -STRETCH * Math.cos(lap)];
  const long = Math.hypot(dx, dz);
  const move = (metres: number, y: number): Place => ({ x: x + (dx / long) * metres, y, z: z + (dz / long) * metres });
  return new Camera(move(-CAMERA.behind, CAMERA.up), move(CAMERA.ahead, CAMERA.lookAt), CAMERA.angle);
}

/** Stage 3, seen from behind the runner. */
export class TrackView {
  readonly #scene: Phaser.Scene;
  readonly #all: Phaser.GameObjects.Group;
  readonly #player: Phaser.GameObjects.Sprite;
  readonly #avatar: AvatarId;
  readonly #sky: Phaser.GameObjects.TileSprite;
  readonly #ground: Phaser.GameObjects.Graphics;
  readonly #coins: Phaser.GameObjects.Image[];
  readonly #stalls: Phaser.GameObjects.Image[];
  readonly #trees: Phaser.GameObjects.Image[];
  readonly #finish: Phaser.GameObjects.Text;
  readonly #board: Phaser.GameObjects.Graphics;
  readonly #coinWords: Phaser.GameObjects.Text;
  readonly #pointWords: Phaser.GameObjects.Text;
  readonly #lapWords: Phaser.GameObjects.Text;
  readonly #speedWords: Phaser.GameObjects.Text;
  readonly #time: Tag;
  readonly #grassTag: Tag;
  /** Milliseconds, without the pauses. */
  #clock = 0;

  constructor(scene: Phaser.Scene, player: Phaser.GameObjects.Sprite, avatar: AvatarId) {
    this.#scene = scene;
    this.#player = player;
    this.#avatar = avatar;
    this.#all = scene.add.group();
    const { name, width, height } = horizonPicture(scene);
    this.#sky = scene.add.tileSprite(0, 0, width, height, name).setOrigin(0);
    this.#ground = scene.add.graphics();
    const images = (count: number, texture: (index: number) => string, originY: number) =>
      Array.from({ length: count }, (_, index) => scene.add.image(0, 0, texture(index)).setOrigin(0.5, originY));
    this.#coins = images(72, () => thingPicture(scene, 'coin'), 1);
    this.#stalls = images(20, (index) => personPicture(scene, index % 2 ? 'stall-1' : 'stall-2'), 70 / 78);
    this.#trees = images(TREES.length, () => thingPicture(scene, 'tree'), 160 / 170);
    this.#finish = addText(scene, 0, 0, ' FINISH ', { size: 40, colour: COLOURS.deep, isHeading: true }).setOrigin(0.5, 1).setBackgroundColor('#ffcb40');

    const back = scene.add.graphics().fillStyle(COLOURS.deep, 0.94).fillRoundedRect(12, 10, 218, 210, 13).setDepth(HUD_DEPTH);
    this.#board = scene.add.graphics().setDepth(HUD_DEPTH);
    const words = (x: number, y: number, size: number, colour?: number) => addText(scene, x, y, '', { size, colour }).setDepth(HUD_DEPTH);
    this.#coinWords = words(22, 14, 28, COLOURS.yellow);
    this.#pointWords = words(22, 48, 16);
    const energy = words(22, 95, 13, COLOURS.faded).setText('SPRINT ENERGY');
    this.#lapWords = words(134, 150, 18);
    this.#speedWords = words(134, 176, 16, COLOURS.faded);
    this.#time = new Tag(scene, SCREEN.width / 2, 40, { size: 32, height: 52 }).setDepth(HUD_DEPTH);
    this.#grassTag = new Tag(scene, SCREEN.width / 2, 92, { size: 18, height: 36, fill: 0x9c2f1c }).setDepth(HUD_DEPTH);
    this.#all.addMultiple([
      this.#sky, this.#ground, ...this.#coins, ...this.#stalls, ...this.#trees, this.#finish, back, this.#board,
      this.#coinWords, this.#pointWords, this.#lapWords, this.#speedWords, energy, this.#time, this.#grassTag,
    ]);
  }

  draw(track: Track, seconds: number): void {
    this.#clock += seconds * 1000;
    const camera = cameraFor(track);
    const { horizon } = camera;
    // It turns with the runner. The picture is half of the way around, and then repeats.
    this.#sky.setY(horizon - this.#sky.height + 1).setTilePosition(camera.heading * (this.#sky.width / Math.PI) - SCREEN.width / 2, 0);
    this.#drawGround(track, camera);

    const { allCoins, stalls, lap, lane } = track;
    allCoins.forEach((coin, index) => {
      const image = this.#coins[index]!;
      this.#place(image, camera, coin.lap, coin.lane, 0.85, !coin.isTaken && Math.abs(coin.lap - lap) < 2);
      image.setScale(image.scaleX * Math.max(0.15, Math.abs(Math.cos(this.#clock / 260 + index))), image.scaleY);
    });
    stalls.forEach((stall, index) => this.#place(this.#stalls[index]!, camera, stall.lap, stall.lane, PICTURE_METRES, true));
    TREES.forEach((tree, index) => this.#place(this.#trees[index]!, camera, tree.lap, tree.lane, 5.6, true));
    const gate = camera.see(onTrack(0, 39.5, 3.2));
    this.#finish.setVisible(lap > 4 && gate.far > NEAREST).setPosition(gate.x, gate.y).setScale(gate.size / 24).setDepth(depthOf(gate.far));

    if (lap > 4) this.#drawPosts(camera);

    const isRunning = track.phase === 'live' && track.speed > 0.5;
    this.#player.setTexture(avatarFromBehind(this.#scene, this.#avatar, walkingStep(track.distance * 62, isRunning)));
    const hop = isRunning ? Math.abs(Math.sin(track.distance * 0.75)) * 0.07 : 0;
    const place = onTrack(lap, lane, hop);
    stand(this.#player, camera, place, PICTURE_METRES).setAngle(track.lean * 7 + (track.slowFor > 0 ? Math.sin(track.age * 30) * 6 : 0));
    this.#drawBoard(track);
  }

  #place(image: Phaser.GameObjects.Image, camera: Camera, lap: number, lane: number, metres: number, isThere: boolean): void {
    const place = onTrack(lap, lane);
    const { far } = camera.see(place);
    if (!isThere || far < NEAREST || far > FURTHEST) image.setVisible(false);
    else stand(image, camera, place, metres);
  }

  #drawGround(track: Track, camera: Camera): void {
    const art = this.#ground.clear();
    const { horizon } = camera;
    art.fillStyle(0x74b066).fillRect(0, horizon, SCREEN.width, SCREEN.height - horizon);

    /** One piece of the ground, between two lanes and two parts of the lap. */
    const piece = (colour: number, from: number, to: number, inside: number, outside: number, alpha = 1) => {
      const [a, b] = [camera.see(onTrack(from, inside)), camera.see(onTrack(from, outside))];
      const [c, d] = [camera.see(onTrack(to, outside)), camera.see(onTrack(to, inside))];
      if (Math.min(a.far, b.far, c.far, d.far) < NEAREST) return;
      // Two triangles are much faster than Phaser's any-shape fill.
      art.fillStyle(colour, alpha).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y).fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
    };
    // Small pieces near the runner, and big ones further away.
    const cuts: number[] = [];
    for (let lap = track.lap - 0.2; lap < track.lap + 0.5; lap += 0.02) cuts.push(lap);
    for (let lap = track.lap + 0.5; lap < track.lap + LAP - 0.2; lap += 0.08) cuts.push(lap);
    for (let index = cuts.length - 2; index >= 0; index--) {
      const [from, to] = [cuts[index]!, cuts[index + 1]! + 0.0006];
      const isNear = from < track.lap + 0.9;
      piece(COLOUR.edge, from, to, TRACK.inside - 0.25, TRACK.outside + 0.25);
      piece(COLOUR.track, from, to, TRACK.inside, TRACK.outside);
      if (isNear) for (const lane of LANES.slice(1, -1)) piece(COLOUR.line, from, to, lane - 0.05, lane + 0.05, 0.85);
    }
    // Stripes that move past show the speed.
    const stripe = LAP / 72;
    for (let index = Math.floor((track.lap - 0.2) / stripe); index * stripe < track.lap + 0.7; index += 1) {
      if (index % 2 === 0) for (const [inside, outside] of [[28, TRACK.inside - 0.25], [TRACK.outside + 0.25, 52]] as const) {
        const quarter = stripe / 4;
        for (let part = 0; part < 4; part++) piece(0x8cc07a, index * stripe + part * quarter, index * stripe + (part + 1) * quarter + 0.0006, inside, outside, 0.55);
      }
    }
    // The start line is also the finish line.
    for (let square = 0; square < 16; square++) {
      const width = (TRACK.outside - TRACK.inside) / 16;
      for (const row of [0, 1]) {
        piece((square + row) % 2 ? 0x23323f : 0xffffff, row * 0.012, (row + 1) * 0.012, TRACK.inside + square * width, TRACK.inside + (square + 1) * width);
      }
    }
  }

  /** Holds up the FINISH sign. */
  #drawPosts(camera: Camera): void {
    for (const lane of [TRACK.inside - 0.5, TRACK.outside + 0.5]) {
      const [foot, top] = [camera.see(onTrack(0, lane)), camera.see(onTrack(0, lane, 4.1))];
      if (foot.far > NEAREST) this.#ground.lineStyle(0.16 * foot.size, COLOURS.yellow).lineBetween(foot.x, foot.y, top.x, top.y);
    }
  }

  #drawBoard(track: Track): void {
    const { coins, points, timeLeft, energy, lap, lane, speed, allCoins, stalls, isSprinting } = track;
    this.#coinWords.setText(`${coins} / ${COINS_NEEDED} coins`).setColor(coins >= COINS_NEEDED ? '#7aeacd' : '#ffcb40');
    this.#pointWords.setText(`${points} points`);
    this.#lapWords.setText(`LAP ${Math.min(100, Math.floor((lap / LAP) * 100))}%`);
    this.#speedWords.setText(`${speed.toFixed(1)} m/s`);
    this.#time.say(`${timeLeft < LATE ? timeLeft.toFixed(1) : Math.ceil(timeLeft)} s`, timeLeft < LATE ? 0x9c2f1c : COLOURS.deep);
    this.#grassTag.say(track.phase === 'live' && isOnGrass(track) ? 'Off track  •  grass slows you' : undefined);

    const art = this.#board.clear();
    art.fillStyle(COLOURS.panel).fillRoundedRect(24, 78, 194, 16, 8);
    if (energy > 4) art.fillStyle(isSprinting ? COLOURS.yellow : COLOURS.mint).fillRoundedRect(24, 78, 1.94 * energy, 16, 8);
    // The map: the long side of the oval lies flat.
    const spot = (at: number, from: number) => ({
      x: MAP.x + Math.sin(at) * MAP.across * (from / 40),
      y: MAP.y + Math.cos(at) * MAP.down * (from / 40),
    });
    art.lineStyle(11, 0xc9603f).strokeEllipse(MAP.x, MAP.y, MAP.across * 2, MAP.down * 2, 48);
    for (const coin of allCoins) {
      if (coin.isTaken) continue;
      const { x, y } = spot(coin.lap, coin.lane);
      art.fillStyle(COLOURS.yellow).fillCircle(x, y, 1.6);
    }
    for (const stall of stalls) {
      const { x, y } = spot(stall.lap, stall.lane);
      art.fillStyle(COLOURS.sign).fillRect(x - 2.5, y - 2.5, 5, 5);
    }
    const start = spot(0, 40);
    art.fillStyle(0xffffff).fillRect(start.x - 1.5, start.y - 8, 3, 16);
    const me = spot(lap, lane);
    art.fillStyle(COLOURS.deep).fillCircle(me.x, me.y, 7.5).fillStyle(COLOURS.cream).fillCircle(me.x, me.y, 5);
  }
}
