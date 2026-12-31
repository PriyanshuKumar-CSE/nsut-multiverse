import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { currentPlayer } from '../../core/current-player';
import { COLOURS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { addMovement } from '../../core/movement';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { BuildingView, DEPTH, SCALE, depthAt } from './building-view';
import { Effects } from './effects';
import { GuardViews } from './guard-views';
import { HurdleViews } from './hurdle-views';
import { Hud } from './hud';
import { interiorOf } from './interior';
import {
  DUCK_MS, STAGES, currentGoal, duck, hideOrLeave, isGateShut, newEscape, score, skipIntro, tick, titleFor, type Escape, type Guard, type Push,
} from './logic';
import { PLAN, distance, inFrontOf, nextSpot, roomNamed, wayTo, type Point } from './map';
import { makeSmallPictures } from './pictures';
import { showRoof } from './roof';
import { Sounds, type Mood } from './sounds';
import { makeSpookyPictures } from './spooky-pictures';

/** How quickly the player reaches full speed, and stops. */
const QUICKNESS = 14;
/** How far the camera looks ahead of the player, in pixels. */
const LOOK_AHEAD = { x: 105, y: 58 } as const;
/** Everything stands still for a moment when a guard jumps out. */
const FREEZE_MS = 130;
const STEP_EVERY = 0.27;
const FEEL = { heartbeat: 150, boots: 170, ghost: 190 } as const;
/** What each floor sounds like. */
const MUSIC = { 1: 'sneaking', 2: 'fest', 3: 'haunted' } as const;

const isAfterPlayer = ({ mode }: Guard): boolean => mode === 'alert' || mode === 'chase';

export class BlocksScene extends MissionScene {
  private escape!: Escape;
  private avatar!: AvatarId;
  private direction!: () => Phaser.Math.Vector2;
  /** Follows what the player presses, a little smoothly. */
  private push!: Push;
  private ahead!: Push;

  private building!: BuildingView;
  private guards!: GuardViews;
  private hurdles!: HurdleViews;
  private tangle!: Phaser.GameObjects.Image;
  private effects!: Effects;
  private hud!: Hud;
  private sounds!: Sounds;
  private player!: Phaser.GameObjects.Sprite;
  private key!: Phaser.GameObjects.Image;
  private marks!: Phaser.GameObjects.Graphics;
  /** False until the player lets go, so that a key held since the last floor doesn't close the next card. */
  private canSkip!: boolean;
  private drawRoof?: (ms: number) => void;

  // These only count while the Mission is running.
  private ms!: number;
  private floorAt!: number;
  private newsAt!: number;
  private freezeMs!: number;
  private nextStep!: number;
  private nextBoot!: number;
  private nextBeat!: number;
  private nextMoan!: number;
  private wasDown!: boolean;

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.escape = newEscape(this.startStage, this.isDemo, Math.random);
    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.push = this.ahead = { x: 0, y: 0 };
    this.ms = this.floorAt = this.freezeMs = this.nextStep = this.nextBoot = this.nextBeat = this.nextMoan = 0;
    this.wasDown = false;
    this.newsAt = -Infinity;
    this.drawRoof = undefined;

    makeSmallPictures(this);
    makeSpookyPictures(this);
    this.sounds = new Sounds(this);
    this.building = new BuildingView(this, this.escape.player);
    this.marks = this.add.graphics().setDepth(DEPTH.marks);
    this.key = this.add.image(0, 0, 'blocks-key').setDepth(DEPTH.words - 10);
    this.guards = new GuardViews(this);
    this.hurdles = new HurdleViews(this);
    this.tangle = this.add.image(0, 0, 'blocks-tangle').setOrigin(0.5, 1).setVisible(false);
    this.player = this.add.sprite(0, 0, avatarPicture(this, this.avatar)).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.setPlayer(this.player); // for Potato Mode
    this.effects = new Effects(this, () => this.sounds.thunder());
    this.hud = new Hud(this, () => this.hide(), () => this.duck());

    this.direction = addMovement(this);
    this.input.keyboard?.addKey('SPACE').on('down', () => this.hide());
    this.input.keyboard?.addKey('C').on('down', () => this.duck());
    this.cameras.main.setBackgroundColor(0x417f55).setBounds(0, 0, PLAN.width * SCALE, PLAN.height * SCALE);

    this.startFloor();
    this.draw(0);
  }

  // delta, like this.time, stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.escape.status !== 'playing') return;
    const seconds = Math.min(delta, 100) / 1000;
    this.building.paintMore();
    this.ms += delta;
    if (this.freezeMs > 0) {
      this.freezeMs -= delta;
      return;
    }
    this.ease(seconds);
    this.change(tick(this.escape, delta, this.push));
    this.playSounds(seconds);
    this.look(seconds);
    this.draw(seconds);
    if (this.escape.status !== 'playing') this.end();
  }

  private hide(): void {
    if (this.freezeMs <= 0) this.change(hideOrLeave(this.escape));
  }

  private duck(): void {
    if (this.freezeMs <= 0) this.change(duck(this.escape));
  }

  private ease(seconds: number): void {
    const { x, y } = this.direction();
    // Setting off closes the card.
    const isSettingOff = Math.hypot(x, y) > 0.4;
    if (!isSettingOff) this.canSkip = true;
    else if (this.canSkip) this.escape = skipIntro(this.escape);
    const { phase, hidingIn } = this.escape;
    const canWalk = phase === 'sneaking' && !hidingIn;
    this.push = canWalk ? closer(this.push, { x, y }, seconds * QUICKNESS) : { x: 0, y: 0 };
    this.ahead = closer(this.ahead, this.push, seconds * 2.4);
  }

  /** Every change comes through here, so the screen always matches the rules. */
  private change(next: Escape): void {
    const before = this.escape;
    this.escape = next;
    if (next.stage !== before.stage) {
      this.sounds.stairs();
      this.startFloor();
      return;
    }
    if (next.goalIndex > before.goalIndex) {
      this.sounds.good();
      this.effects.sparkle(interiorOf(next.hidingIn!).seat);
    }
    if (next.hidingIn !== before.hidingIn) this.useDoor(before);
    if (isGateShut(before) && !isGateShut(next)) this.sounds.good();
    if (next.duckMs > before.duckMs) this.sounds.duck();
    if (next.ducked > before.ducked) this.praiseDuck();
    if (next.stuckMs > before.stuckMs) this.getStuck();
    if (next.news?.number !== before.news?.number && next.phase === 'sneaking') this.newsAt = this.ms;
    for (const guard of next.guards) this.react(guard, before.guards.find(({ id }) => id === guard.id));
    if (next.phase !== before.phase) this.startPhase(before);
  }

  private useDoor(before: Escape): void {
    const { hidingIn, player, news } = this.escape;
    this.sounds.door();
    if (hidingIn) this.effects.endAmbush();
    this.effects.puff(player, 7);
    this.tweens.killTweensOf(this.player);
    this.tweens.add({ targets: this.player, scaleX: { from: 0.72, to: 1 }, scaleY: { from: 1.22, to: 1 }, duration: 230, ease: 'Back.easeOut' });
    const wasThrownOut = !hidingIn && news?.number !== before.news?.number;
    if (wasThrownOut) {
      this.sounds.teacher();
      this.cameras.main.shake(150, 0.006);
    }
    if (hidingIn && before.guards.some(isAfterPlayer)) {
      this.sounds.safe();
      this.effects.float(interiorOf(hidingIn).seat, 'SAFE!', COLOURS.mint);
    }
  }

  private praiseDuck(): void {
    const { stage, ducked, player } = this.escape;
    this.sounds.whoosh();
    if (stage === 2) this.hurdles.flutter(player);
    const words = stage === 3 ? ['MISSED ME!', 'BYE, BHOOT!', 'NOPE!'] : ['SMOOTH!', 'LIMBO!', 'NICE!'];
    this.effects.float(player, words[ducked % words.length]!, COLOURS.mint);
  }

  /** Tangled in a banner, or face to face with a ghost. */
  private getStuck(): void {
    const { stage, player } = this.escape;
    this.effects.puff(player, 12);
    if (stage === 3) {
      this.freezeMs = FREEZE_MS;
      this.sounds.boo();
      this.effects.boo();
    } else {
      this.sounds.tangle();
      this.cameras.main.shake(200, 0.008);
    }
  }

  private react(guard: Guard, before: Guard | undefined): void {
    if (guard.mode === 'stuck' && before?.mode !== 'stuck') {
      this.sounds.tangle();
      this.effects.puff(guard, 10);
      this.effects.float(guard, this.escape.stage === 3 ? 'BYE, SIR!' : 'GOTCHA!', COLOURS.yellow, 124);
    }
    if (guard.mode !== 'alert' || before?.mode === 'alert') return;
    if (guard.kind === 'ambush' && !before) {
      this.freezeMs = FREEZE_MS;
      this.sounds.whistle();
      this.effects.ambush();
      this.effects.puff(guard, 10);
    } else {
      this.sounds.spotted();
    }
  }

  private startPhase(before: Escape): void {
    const { phase, news, hearts } = this.escape;
    if (before.phase === 'caught') this.effects.hideCaught();
    if (phase === 'caught') {
      this.sounds.caught();
      this.effects.showCaught(news?.line ?? '', hearts);
    }
    if (phase === 'roof') {
      this.sounds.stairs();
      const { player, draw } = showRoof(this, this.avatar);
      this.setPlayer(player);
      this.drawRoof = draw;
    }
  }

  private startFloor(): void {
    const { stage, player } = this.escape;
    const { floor } = STAGES[stage];
    this.floorAt = this.ms;
    this.canSkip = false;
    this.newsAt = -Infinity;
    this.push = this.ahead = { x: 0, y: 0 };
    this.building.showFloor(floor, player);
    this.hurdles.showFloor(this.escape);
    this.effects.showFloor(floor, this.ms);
    this.guards.setNight(floor === 2);
    this.hud.showFloor(stage, this.isDemo);
    this.cameras.main.centerOn(player.x * SCALE, player.y * SCALE);
    this.stageStarted(stage);
  }

  private end(): void {
    const { status, hearts } = this.escape;
    let reason = 'You reached the roof. Nobody checks attendance here.';
    if (status === 'lost') {
      reason = hearts === 0 ? 'Caught with 74.9%. No, they do not round it up.' : 'The bell rang. Every teacher came out and saw you.';
    }
    this.finish({ outcome: status === 'won' ? 'win' : 'lose', score: score(this.escape), titleId: titleFor(this.escape), reason });
  }

  // ---- Sound ----

  private playSounds(seconds: number): void {
    const { phase, hidingIn, player, guards, ghosts, msLeft } = this.escape;
    this.sounds.playMusic(this.mood(), seconds);
    if (phase !== 'sneaking') return;

    const speed = Math.hypot(this.push.x, this.push.y);
    this.nextStep = speed > 0.25 && !hidingIn ? this.nextStep - seconds * speed : 0.06;
    if (this.nextStep <= 0) {
      this.nextStep = STEP_EVERY;
      this.sounds.step();
      this.effects.puff(player);
    }

    const walking = guards.filter(({ mode }) => mode === 'patrol' || mode === 'chase' || mode === 'return');
    const nearest = Math.min(Infinity, ...walking.map((guard) => distance(guard, player)));
    this.nextBoot -= seconds;
    if (nearest < FEEL.boots && this.nextBoot <= 0) {
      this.nextBoot = guards.some(({ mode }) => mode === 'chase') ? 0.2 : 0.4;
      this.sounds.boot((1 - nearest / FEEL.boots) ** 1.5);
    }
    this.nextBeat -= seconds;
    if (nearest < FEEL.heartbeat && this.nextBeat <= 0) {
      const closeness = 1 - nearest / FEEL.heartbeat;
      this.nextBeat = 1 - closeness * 0.5;
      this.sounds.heartbeat(closeness);
    }
    this.nextMoan -= seconds;
    const ghost = Math.min(Infinity, ...ghosts.filter(({ awayMs }) => awayMs === 0).map((each) => distance(each, player)));
    if (ghost < FEEL.ghost && this.nextMoan <= 0) {
      this.nextMoan = 1.9;
      this.sounds.moan(1 - ghost / FEEL.ghost);
    }
    if (msLeft < 10_000 && Math.floor(msLeft / 500) !== Math.floor((msLeft + seconds * 1000) / 500)) this.sounds.tick();
  }

  private mood(): Mood {
    const { phase, hidingIn, guards, stage } = this.escape;
    if (phase === 'caught') return 'quiet';
    if (phase === 'roof') return 'sneaking';
    if (phase !== 'sneaking') return MUSIC[stage];
    if (hidingIn) return 'hiding';
    return guards.some(isAfterPlayer) ? 'chased' : MUSIC[stage];
  }

  // ---- Drawing: these only show what the rules say. ----

  /** Follows the player, and looks where they are going. */
  private look(seconds: number): void {
    const camera = this.cameras.main;
    const at = this.standing();
    const x = at.x * SCALE + this.ahead.x * LOOK_AHEAD.x - camera.width / 2;
    const y = at.y * SCALE + this.ahead.y * LOOK_AHEAD.y - camera.height / 2 - 14;
    const part = 1 - Math.exp(-seconds * 6.5);
    camera.setScroll(camera.scrollX + (x - camera.scrollX) * part, camera.scrollY + (y - camera.scrollY) * part);
  }

  /** Where the player is drawn: in the corridor, or on the back bench. */
  private standing(): Point {
    const { hidingIn, player } = this.escape;
    if (!hidingIn) return player;
    const { seat, inwards } = interiorOf(hidingIn);
    return { x: seat.x - inwards.x * 5, y: seat.y - inwards.y * 5 };
  }

  private draw(seconds: number): void {
    const { escape, ms } = this;
    this.drawPlayer();
    this.guards.draw(escape);
    const people = [this.standing(), ...escape.guards];
    this.building.sort(people);
    this.building.animate(ms);
    this.hurdles.draw(escape, ms, seconds, people);
    this.drawMarks();
    const isChased = escape.phase === 'sneaking' && escape.guards.some(isAfterPlayer);
    this.effects.draw(escape.player, ms - this.floorAt, isChased, ms, seconds);
    this.hud.draw(escape, ms, ms - this.newsAt);
    if (escape.phase === 'roof') this.drawRoof?.(escape.phaseMs);
  }

  private drawPlayer(): void {
    const { hidingIn, graceMs, phase, duckMs, stuckMs, stage } = this.escape;
    const { x, y } = this.standing();
    const speed = Math.hypot(this.push.x, this.push.y);
    const isWalking = speed > 0.2 && !hidingIn && phase === 'sneaking' && stuckMs === 0;
    const shake = stuckMs > 0 ? Math.sin(this.ms / 24) * 4 : 0;
    if (Math.abs(this.push.x) > 0.15) this.player.setFlipX(this.push.x < 0);
    const isBlinking = graceMs > 0 && phase === 'sneaking' && Math.floor(graceMs / 120) % 2 === 0;
    this.player
      .setTexture(avatarPicture(this, this.avatar, { step: walkingStep(this.ms, isWalking) }))
      .setPosition(x * SCALE + shake, y * SCALE + (hidingIn ? 8 : 0))
      .setAngle(isWalking ? this.push.x * 5 : 0)
      .setDepth(depthAt(y))
      .setAlpha(isBlinking ? 0.35 : 1);
    // Down in a blink, and up again just as fast. Doors squash the player too, so leave them alone at other times.
    const down = Math.min(1, (DUCK_MS - duckMs) / 70, duckMs / 90);
    if (duckMs > 0) this.player.setScale(1 + down * 0.16, 1 - down * 0.4);
    else if (this.wasDown) this.player.setScale(1);
    this.wasDown = duckMs > 0;
    this.tangle.setVisible(stuckMs > 0 && stage === 2).setPosition(this.player.x, this.player.y + 2).setDepth(depthAt(y) + 0.02).setAngle(shake * 2);
    // Behind a desk, so without legs.
    if (hidingIn) this.player.setCrop(0, 0, this.player.width, this.player.height * 0.76);
    else this.player.setCrop();
  }

  /** Arrows on the floor that lead to the goal, crosses on shut doors, and the key. */
  private drawMarks(): void {
    const { stage, phase, hidingIn, player, patience } = this.escape;
    const goal = currentGoal(this.escape);
    const front = inFrontOf(roomNamed(goal.room));
    this.marks.clear();
    const seat = goal.kind === 'key' ? interiorOf(goal.room).seat : front;
    this.key.setVisible(goal.kind === 'key' && phase !== 'roof').setPosition(seat.x * SCALE, seat.y * SCALE - 34 + Math.sin(this.ms / 220) * 5);

    const beat = (this.ms / 900) % 1;
    for (const part of [beat, (beat + 0.5) % 1]) {
      this.marks.lineStyle(5, COLOURS.yellow, 1 - part).strokeEllipse(front.x * SCALE, front.y * SCALE, 20 + part * 62, 13 + part * 40);
    }
    for (const [id, left] of Object.entries(patience)) if (left === 0) this.crossOut(roomNamed(id).door!);
    if (phase !== 'sneaking' || hidingIn) return;

    const way = wayTo(STAGES[stage].floor, front);
    let from: Point = player;
    for (let arrow = 0; arrow < 5; arrow++) {
      const spot = nextSpot(way, player, 5 + arrow * 3);
      if (distance(spot, front) < 8) break;
      const angle = Math.atan2(spot.y - from.y, spot.x - from.x);
      const wave = Math.max(0, Math.sin(this.ms / 170 - arrow * 0.9));
      this.drawArrow(spot, angle, 0.35 + wave * 0.65);
      from = spot;
    }
  }

  private drawArrow({ x, y }: Point, angle: number, alpha: number): void {
    const corner = (turn: number, far: number) => ({ x: x * SCALE + Math.cos(angle + turn) * far, y: y * SCALE + Math.sin(angle + turn) * far * 0.8 });
    const arrow = [corner(0, 12), corner(2.2, 13), corner(Math.PI, 3), corner(-2.2, 13)];
    this.marks.fillStyle(COLOURS.deep, alpha * 0.35).fillPoints(arrow.map((spot) => ({ x: spot.x + 2, y: spot.y + 3 })), true);
    this.marks.fillStyle(COLOURS.yellow, alpha).fillPoints(arrow, true);
  }

  private crossOut({ x, y }: Point): void {
    const [left, top] = [x * SCALE, y * SCALE];
    for (const [thick, colour] of [[12, COLOURS.deep], [7, COLOURS.coral]] as const) {
      this.marks.lineStyle(thick, colour).lineBetween(left - 14, top - 14, left + 14, top + 14).lineBetween(left - 14, top + 14, left + 14, top - 14);
    }
  }
}

function closer(from: Push, to: Push, part: number): Push {
  const step = Math.min(1, part);
  const next = { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step };
  return Math.hypot(next.x, next.y) < 0.02 ? { x: 0, y: 0 } : next;
}
