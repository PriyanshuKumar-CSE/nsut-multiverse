import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { makeInkPicture } from '../../core/picture';
import type { AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { Camera, type Place } from './camera';
import { BALLS, RUN_UP, TARGETS, WINDOWS, type Ball, type Cricket, type Side } from './cricket';
import { avatarFromBehind, dogPicture, personPicture, PICTURE_METRES } from './people';
import { HUD_DEPTH, depthOf, paintField, paintPitch, stand, thingPicture } from './scenery';
import { Scoreboard } from './scoreboard';
import { Tag } from '../../core/tag';

const VIEW = new Camera({ x: 0.65, y: 2.88, z: 13.84 }, { x: 0, y: 0.66, z: 5.4 }, 50);
const BATTER: Place = { x: -0.95, y: 0, z: 9.3 };
/** The hands, from the batter's feet, in metres. */
const HANDS = { x: 0.31, y: 0.34 } as const;
const BAT = { metres: 1.15, ready: -150, hit: -80, end: 95, swingTime: 0.2, restAt: 0.75 } as const;
const HAND: Place = { x: 0.35, y: 1.9, z: -9 };
/** Where the ball is when it reaches the bat. */
const ARRIVES: Record<Side, number> = { [-1]: -0.3, 0: 0.25, 1: 0.8 };
const BAT_Z = 8.9;
const BLOCKER = { x: 6.6, z: 0 } as const;
const FIELDERS = [[-15, -19], [14, -18], [-10.5, -7], [11.5, -9]] as const;
const SIDE_WORDS: Record<Side, string> = { [-1]: '←  HIT LEFT', 0: '↑  HIT STRAIGHT', 1: 'HIT RIGHT  →' };

const between = (from: number, to: number, share: number) => from + (to - from) * Math.max(0, Math.min(1, share));

/** How far along its way the ball is: 0 is the bowler's hand and 1 is the bat. */
const progress = ({ age, ball }: Cricket): number => (age - RUN_UP) / ball.flight;

function ballPlace({ bounce, height, line, kind }: Ball, along: number): Place {
  const isSpin = kind === 'OFF SPIN' || kind === 'LEG SPIN';
  // Spin turns when it bounces, and swing bends in the air.
  const turned = isSpin ? Math.max(0, (along - bounce) / (1 - bounce)) : kind === 'SWING' ? along * along : along;
  const y = along < bounce ? HAND.y * (1 - (along / bounce) ** 2) : height * Math.sin((Math.min(1, (along - bounce) / (1 - bounce)) * Math.PI) / 2);
  return { x: HAND.x + (ARRIVES[line] - HAND.x) * turned, y: Math.max(0.05, y), z: HAND.z + (BAT_Z - HAND.z) * along };
}

/** Stage 1, seen from behind the batter. */
export class CricketView {
  readonly #scene: Phaser.Scene;
  readonly #all: Phaser.GameObjects.Group;
  readonly #player: Phaser.GameObjects.Sprite;
  readonly #avatar: AvatarId;
  readonly #bat: Phaser.GameObjects.Image;
  readonly #bowler: Phaser.GameObjects.Image;
  readonly #ball: Phaser.GameObjects.Image;
  readonly #shadow: Phaser.GameObjects.Ellipse;
  readonly #blockers: Phaser.GameObjects.Image[];
  readonly #blockedTag: Tag;
  readonly #score: Scoreboard;
  readonly #timing: TimingBar;
  /** Where the ball was hit. */
  #hitAt: Place = HAND;
  /** Milliseconds, without the pauses. */
  #clock = 0;

  constructor(scene: Phaser.Scene, player: Phaser.GameObjects.Sprite, avatar: AvatarId) {
    this.#scene = scene;
    this.#player = player;
    this.#avatar = avatar;
    this.#all = scene.add.group();
    makeInkPicture(scene, 'ground-field-cricket', SCREEN.width, SCREEN.height, (ink) => paintField(ink, VIEW, 13, paintPitch));
    this.#all.add(scene.add.image(0, 0, 'ground-field-cricket').setOrigin(0));
    for (const [x, z] of FIELDERS) stand(this.#image(personPicture(scene, 'fielder')), VIEW, { x, y: 0, z }, PICTURE_METRES);
    for (const place of [{ x: 0.25, y: 0, z: -9.9 }, { x: 0.25, y: 0, z: 10.2 }]) {
      stand(this.#image(thingPicture(scene, 'wicket'), 0.98), VIEW, place, 0.76);
    }
    this.#bowler = this.#image(personPicture(scene, 'bowler'));
    this.#blockers = [0, 1, 2].map(() => this.#image(dogPicture(scene, 'sitting')));
    this.#shadow = scene.add.ellipse(0, 0, 10, 4, 0x14300f, 0.4);
    this.#ball = this.#image(thingPicture(scene, 'ball'), 0.5);
    this.#bat = this.#image(thingPicture(scene, 'bat'), 0.06);
    this.#blockedTag = new Tag(scene, 0, 0, { size: 16, fill: 0x9c2f1c }).setDepth(HUD_DEPTH - 1);
    this.#score = new Scoreboard(scene);
    this.#timing = new TimingBar(scene);
    this.#all.addMultiple([this.#shadow, this.#blockedTag, this.#score, this.#timing]);
  }

  #image(texture: string, originY = 70 / 78): Phaser.GameObjects.Image {
    const image = this.#scene.add.image(0, 0, texture).setOrigin(0.5, originY);
    this.#all.add(image);
    return image;
  }

  destroy(): void {
    this.#all.destroy(true);
  }

  draw(cricket: Cricket, seconds: number, hasPower: boolean): void {
    this.#clock += seconds * 1000;
    const { phase, age, chase, chases, runs, ballsBowled } = cricket;
    this.#score.show(`CHASE ${chase + 1} OF ${chases}`, `${runs} / ${TARGETS[chase]}`, 'RUNS', Array.from({ length: BALLS }, (_, ball) => ball < ballsBowled), 'BALLS');
    this.#timing.setVisible(phase !== 'card').show(cricket, hasPower);
    this.#drawBowler(cricket);
    this.#drawBall(cricket);
    this.#drawBlockers(cricket);

    const { x, y, size } = VIEW.see(BATTER);
    const isSwinging = phase === 'after' && !cricket.shot?.isLeft && age < BAT.restAt;
    const lean = isSwinging ? (cricket.shot?.aim ?? 0) * 5 + 3 : 0;
    this.#player.setTexture(avatarFromBehind(this.#scene, this.#avatar, 'standing'));
    stand(this.#player, VIEW, BATTER, PICTURE_METRES).setAngle(lean);
    const breath = Math.sin((phase === 'live' ? 0 : this.#clock) / 300) * 3;
    this.#bat
      .setPosition(x + HANDS.x * size, y - HANDS.y * size)
      .setScale((BAT.metres * size) / this.#bat.height)
      .setAngle(isSwinging ? between(BAT.hit, BAT.end, age / BAT.swingTime) : BAT.ready + breath)
      .setDepth(this.#player.depth + 0.1);
  }

  #drawBowler({ phase, age }: Cricket): void {
    const isRunning = phase === 'ready' && age > 0.5;
    const z = isRunning ? between(-16, -10, (age - 0.5) / 0.7) : phase === 'live' || phase === 'after' ? -10 : -16;
    const step = Math.floor(age * 9) % 2 ? 'bowler-left' : 'bowler-right';
    this.#bowler.setTexture(personPicture(this.#scene, isRunning || (phase === 'live' && age < RUN_UP + 0.1) ? step : 'bowler'));
    stand(this.#bowler, VIEW, { x: -0.6, y: 0, z }, PICTURE_METRES);
  }

  #drawBall(cricket: Cricket): void {
    const along = progress(cricket);
    let place: Place | undefined;
    if (cricket.phase === 'live') {
      place = ballPlace(cricket.ball, Math.max(0, along));
      this.#hitAt = place;
    } else if (cricket.phase === 'after') place = this.#afterHit(cricket);
    const isSeen = place !== undefined && place.z < 12;
    this.#ball.setVisible(isSeen);
    this.#shadow.setVisible(isSeen);
    if (!place || !isSeen) return;
    stand(this.#ball, VIEW, place, 0.24).setAngle(place.z * 90);
    const { x, y, size, far } = VIEW.see({ ...place, y: 0 });
    this.#shadow.setPosition(x, y).setSize(0.26 * size, 0.09 * size).setDepth(depthOf(far) - 0.2);
  }

  /** Where the ball goes next. It never hits anyone: the dog and the players take it. */
  #afterHit({ shot, age, chase, blocked }: Cricket): Place | undefined {
    if (!shot) return undefined;
    const from = this.#hitAt;
    const to = (x: number, z: number, high: number, seconds: number): Place => {
      const share = Math.min(1, age / seconds);
      return { x: between(from.x, x, share), y: from.y * (1 - share) + high * Math.sin(share * Math.PI) + 0.08, z: between(from.z, z, share) };
    };
    if (shot.isBlocked) {
      if (age < 0.4) return to(blocked * (BLOCKER.x - 0.4), BLOCKER.z, 0.3, 0.4);
      // The dog has it in its mouth, and its picture shows that.
      return chase === 1 ? undefined : { x: blocked * (BLOCKER.x + (age - 0.4) * 9), y: 0.1, z: BLOCKER.z - (age - 0.4) * 5 };
    }
    if (shot.runs === 6) return to(shot.aim * 24, -52, 13, 1.25);
    if (shot.runs === 4) return to(shot.aim * 24, -38, 1.2, 1.1);
    if (shot.runs > 0) return to(shot.aim * 9 + 1, -12, 0.5, 1);
    return { x: from.x, y: from.y, z: from.z + age * 16 };
  }

  #drawBlockers({ phase, blocked, chase, shot, age }: Cricket): void {
    const isHere = blocked !== 0 && phase !== 'card';
    const hasBall = phase === 'after' && shot?.isBlocked === true && age > 0.4;
    const away = hasBall ? (age - 0.4) * 8 : 0;
    const now = this.#clock;
    const trot = Math.floor(now / 110) % 2;
    this.#blockers.forEach((blocker, index) => {
      blocker.setVisible(false);
      if (!isHere || (chase === 1 && index > 0)) return;
      if (chase === 1) {
        blocker.setTexture(dogPicture(this.#scene, hasBall ? (trot ? 'run-1' : 'run-2') : 'sitting')).setOrigin(0.5, 50 / 56);
        stand(blocker, VIEW, { x: blocked * (BLOCKER.x + away), y: 0, z: BLOCKER.z }, 1.6).setFlipX(hasBall ? blocked < 0 : blocked > 0);
        return;
      }
      if (index === 2) {
        blocker.setTexture(thingPicture(this.#scene, 'football')).setOrigin(0.5);
        stand(blocker, VIEW, { x: blocked * BLOCKER.x + Math.sin(now / 380) * 0.8, y: 0.2, z: BLOCKER.z + 0.5 }, 0.45).setAngle(now / 4);
        return;
      }
      const shirt = index === 0 ? 'red' : 'blue';
      const jog = Math.sin(now / 260 + index * 2) * 0.35;
      blocker.setTexture(personPicture(this.#scene, `${shirt}-${trot ? 'left' : 'right'}`)).setOrigin(0.5, 70 / 78).setFlipX(false);
      stand(blocker, VIEW, { x: blocked * (BLOCKER.x - 0.9 + index * 1.9 + away * 0.6) + jog, y: 0, z: BLOCKER.z - index * 1.6 }, PICTURE_METRES);
    });
    const { x, y } = VIEW.see({ x: blocked * BLOCKER.x, y: chase === 1 ? 1.75 : 2.5, z: BLOCKER.z });
    this.#blockedTag.setPosition(x, y).say(isHere && !hasBall ? '✕ BLOCKED' : undefined);
  }
}

const BAR = { width: 324, bat: 244, y: 27 } as const;
const GREEN = 0x3fae6a;
const ORANGE = 0xe08a2c;

/** What ball is coming, where to hit it, and a dot that must be in the green. */
class TimingBar extends Phaser.GameObjects.Container {
  readonly #kind: Phaser.GameObjects.Text;
  readonly #side: Phaser.GameObjects.Text;
  readonly #art: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    super(scene, SCREEN.width / 2, 52);
    const back = scene.add.graphics().fillStyle(COLOURS.deep, 0.94).fillRoundedRect(-186, -44, 372, 100, 13);
    this.#kind = addText(scene, -166, -20, '', { size: 18 }).setOrigin(0, 0.5);
    this.#side = addText(scene, 166, -20, '', { size: 20, colour: COLOURS.yellow }).setOrigin(1, 0.5);
    this.#art = scene.add.graphics();
    this.add([back, this.#kind, this.#side, this.#art]).setDepth(HUD_DEPTH);
    scene.add.existing(this);
  }

  show(cricket: Cricket, hasPower: boolean): void {
    const { ball, phase } = cricket;
    this.#kind.setText(`${ball.kind}  ${ball.kmh} km/h`);
    this.#side.setText(SIDE_WORDS[ball.line]);
    const left = -BAR.width / 2;
    const bat = left + BAR.bat;
    const wide = (seconds: number) => Math.min(80, (BAR.bat * seconds) / ball.flight);
    const [good, perfect] = [wide(WINDOWS[hasPower ? 'power' : 'normal'].good), wide(WINDOWS[hasPower ? 'power' : 'normal'].perfect)];
    const along = phase === 'ready' ? 0 : progress(cricket);
    this.#art
      .clear()
      .fillStyle(COLOURS.panel).fillRoundedRect(left, BAR.y - 6, BAR.width, 12, 6)
      .fillStyle(ORANGE).fillRect(bat - good, BAR.y - 9, good * 2, 18)
      .fillStyle(GREEN).fillRect(bat - perfect, BAR.y - 14, perfect * 2, 28)
      .fillStyle(COLOURS.cream).fillTriangle(bat - 7, BAR.y - 23, bat + 7, BAR.y - 23, bat, BAR.y - 14);
    if (phase !== 'after') {
      const dot = left + Math.max(0, Math.min(BAR.width, BAR.bat * along));
      this.#art.fillStyle(COLOURS.deep).fillCircle(dot, BAR.y, 11).fillStyle(COLOURS.cream).fillCircle(dot, BAR.y, 8);
    }
  }
}
