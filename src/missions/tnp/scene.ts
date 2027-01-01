import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { avatarBack } from '../../core/avatar-back';
import { currentPlayer } from '../../core/current-player';
import { COLOURS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { addMovement } from '../../core/movement';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { Tag } from '../../core/tag';
import { CHATTERS, CIRCLE, chatterAt } from './chatters';
import { CARD_MS, CARD_SLIDE_MS, Hud } from './hud';
import { BUSY_MS, POINTS_NEEDED, act, answer, canHaveChai, chattersNow, goalOf, hasMoodChanged, newDay, score, speak, tick, titleFor, wayToGoal, type Day } from './logic';
import { CHAI, HR_PLACES, ROUND_PLACES, WORLD, distance, nextPlace, type Floor, type Point } from './map';
import { DEPTH, OfficeView, depthAt } from './office-view';
import { addPerson } from './paint-person';
import { PEOPLE, type Person } from './people';
import { TOPICS } from './questions';
import { RoundView, shoutOf } from './round-view';

/** How quickly the player reaches full speed, and stops. */
const QUICKNESS = 14;
/** How far the camera looks ahead of the player, in pixels. */
const LOOK_AHEAD = { x: 95, y: 55 } as const;
/** In a round, where the player's seat goes on the screen, above the questions. */
const SEAT_ON_SCREEN = { 1: { x: 682, y: 184 }, 2: { x: 760, y: 230 }, 3: { x: 682, y: 184 } } as const;
/** How close the player must be to hear someone. */
const EARSHOT = 120;
const NEWS_FOR = 3200;
const PATH_EVERY_MS = 150;
const CARD_LEAST_MS = 2200;

interface OnFloor {
  readonly person: Person;
  readonly picture: Phaser.GameObjects.Image;
}

export class TnpScene extends MissionScene {
  private day!: Day;
  private avatar!: AvatarId;
  private direction!: () => Phaser.Math.Vector2;
  /** Follows what the player presses, a little smoothly. */
  private push!: Point;
  private ahead!: Point;

  private office!: OfficeView;
  private floor?: Floor;
  private people!: readonly OnFloor[];
  private hr!: Phaser.GameObjects.Image;
  private chatters!: ReadonlyMap<string, { readonly picture: Phaser.GameObjects.Image; readonly tag: Tag }>;
  private speech!: Tag;
  private player!: Phaser.GameObjects.Sprite;
  private marks!: Phaser.GameObjects.Graphics;
  private hud!: Hud;
  private rounds!: RoundView;

  // These only count while the Mission is running.
  private ms!: number;
  private cardMs!: number;
  private pathAt!: number;
  private path!: readonly Point[];
  private news?: { readonly line: string; readonly at: number };

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.day = newDay(this.startStage, this.isDemo, Math.random);
    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.push = this.ahead = { x: 0, y: 0 };
    this.ms = this.cardMs = 0;
    this.pathAt = -Infinity;
    this.path = [];
    this.floor = this.news = undefined;

    this.office = new OfficeView(this);
    this.marks = this.add.graphics().setDepth(DEPTH.marks);
    this.people = PEOPLE.map((person) => ({ person, picture: addPerson(this, person.x, person.y, person.look, person.pose).setDepth(depthAt(person.y)) }));
    this.hr = addPerson(this, 0, 0, 'hr');
    this.chatters = new Map(
      CHATTERS.map(({ id, look }) => [id, {
        picture: addPerson(this, 0, 0, look),
        tag: new Tag(this, 0, 0, { size: 14, fill: COLOURS.coral, colour: COLOURS.deep }).setDepth(DEPTH.words),
      }]),
    );
    this.speech = new Tag(this, 0, 0, { size: 17, fill: COLOURS.cream, colour: COLOURS.deep, wrap: 250 }).setDepth(DEPTH.words + 1);
    this.player = this.add.sprite(0, 0, avatarPicture(this, this.avatar)).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.setPlayer(this.player); // for Potato Mode

    const onAnswer = (index: number) => this.change(answer(this.day, index));
    const onSpeak = () => this.change(speak(this.day));
    const onUse = () => this.change(act(this.day));
    this.hud = new Hud(this, onUse);
    this.direction = addMovement(this);
    this.rounds = new RoundView(this, Phaser.Math.RND.pick(TOPICS), { onAnswer, onSpeak });
    ['ONE', 'TWO', 'THREE'].forEach((key, index) => this.input.keyboard?.addKey(key).on('down', () => onAnswer(index)));
    this.input.keyboard?.addKey('SPACE').on('down', () => (this.day.phase === 'walking' ? onUse() : onSpeak()));

    this.startStageView();
    const { x, y } = this.lookAt();
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height).setScroll(x, y);
    this.draw();
  }

  // delta, like this.time, stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.day.status !== 'playing') return;
    const seconds = Math.min(delta, 100) / 1000;
    this.ms += delta;
    this.cardMs += delta;
    this.ease(seconds);
    // Setting off closes the card, once there was time to see it.
    if (this.cardMs > CARD_LEAST_MS && Math.hypot(this.push.x, this.push.y) > 0.4) this.cardMs = Math.max(this.cardMs, CARD_MS - CARD_SLIDE_MS);
    this.change(tick(this.day, delta, this.push));
    this.follow(seconds);
    this.draw();
    if (this.day.status !== 'playing') this.end();
  }

  private ease(seconds: number): void {
    const canWalk = this.day.phase === 'walking' && !this.day.busy;
    this.push = canWalk ? closer(this.push, this.direction(), seconds * QUICKNESS) : { x: 0, y: 0 };
    this.ahead = closer(this.ahead, this.push, seconds * 2.4);
  }

  /** Every change comes through here, so the screen always matches the rules. */
  private change(next: Day): void {
    const before = this.day;
    this.day = next;
    if (next === before) return;
    if (next.stage !== before.stage) this.startStageView();
    if (next.confidence < before.confidence) this.cameras.main.shake(180, 0.006);
    if (next.reply !== before.reply || hasMoodChanged(next) !== hasMoodChanged(before)) this.rounds.bounceHr();
    if (next.wasLate && !before.wasLate) this.tell('Your name was called, and you were not there! -1 Confidence');
    if (next.hadChai && !before.hadChai) this.tell('Ahh, chai. +1 Confidence!');
    if (next.hasCard && !before.hasCard) this.tell('ID card ready! In the photo you are blinking. Now go back down.');
    // A jump to the other floor.
    if (next.player.floor !== before.player.floor) {
      this.ahead = { x: 0, y: 0 };
      this.cameras.main.fadeIn(260, 11, 31, 36);
    }
  }

  private tell(line: string): void {
    this.news = { line, at: this.ms };
  }

  private startStageView(): void {
    this.cardMs = 0;
    this.news = undefined;
    this.hud.showStage(this.day.stage, this.isDemo);
    this.stageStarted(this.day.stage);
  }

  private end(): void {
    const { status } = this.day;
    this.finish({ outcome: status === 'won' ? 'win' : 'lose', score: score(this.day), titleId: titleFor(this.day), reason: this.reason() });
  }

  private reason(): string {
    const { status, stage, confidence, points, isStruckOff } = this.day;
    if (status === 'won') return 'You got the job! Your joining date will be announced. Eventually.';
    if (isStruckOff) return 'They called your name. The cooler answered. It got the job.';
    if (stage === 1) return 'Your resume was shortlisted. For recycling.';
    if (stage === 3) return 'The HR will call you. The HR does not have your number.';
    if (confidence === 0) return 'You interrupted everyone. Then security interrupted you.';
    return `You made ${points} of ${POINTS_NEEDED} points. The panel thought you were a chair.`;
  }

  // ---- The camera ----

  /** Where the camera's top left corner should be. */
  private lookAt(): Point {
    const { phase, player, stage } = this.day;
    if (phase !== 'walking') {
      const { seat } = ROUND_PLACES[stage];
      const at = SEAT_ON_SCREEN[stage];
      return { x: seat.x - at.x, y: seat.y - at.y };
    }
    const { width, height } = this.cameras.main;
    return { x: player.x + this.ahead.x * LOOK_AHEAD.x - width / 2, y: player.y + this.ahead.y * LOOK_AHEAD.y - height / 2 - 20 };
  }

  /** Follows the player, and looks where they are going. */
  private follow(seconds: number): void {
    const camera = this.cameras.main;
    const { x, y } = this.lookAt();
    const part = 1 - Math.exp(-seconds * 6.5);
    camera.setScroll(camera.scrollX + (x - camera.scrollX) * part, camera.scrollY + (y - camera.scrollY) * part);
  }

  // ---- Drawing: these only show what the rules say. ----

  private draw(): void {
    const { floor } = this.day.player;
    if (floor !== this.floor) {
      this.floor = floor;
      this.office.showFloor(floor);
    }
    this.drawPlayer();
    this.drawPeople(floor);
    this.marks.clear();
    this.drawChatters(floor);
    if (this.day.phase === 'walking') this.drawWay();
    this.hud.draw(this.day, this.ms, this.cardMs, this.news && this.ms - this.news.at < NEWS_FOR ? this.news.line : undefined);
    this.rounds.draw(this.day);
  }

  private drawPlayer(): void {
    const { phase, stage, player } = this.day;
    if (phase !== 'walking') {
      const { seat } = ROUND_PLACES[stage];
      // At the big table the player faces us. At a desk they face the HR.
      const picture = stage === 2 ? avatarPicture(this, this.avatar) : avatarBack(this, this.avatar, { size: 1 });
      this.player.setTexture(picture).setPosition(seat.x, seat.y - (stage === 2 ? 0 : 10)).setAngle(0).setDepth(depthAt(stage === 2 ? seat.y : seat.y - 3));
      return;
    }
    const isWalking = Math.hypot(this.push.x, this.push.y) > 0.2;
    if (Math.abs(this.push.x) > 0.15) this.player.setFlipX(this.push.x < 0);
    this.player
      .setTexture(avatarPicture(this, this.avatar, { step: walkingStep(this.ms, isWalking) }))
      .setPosition(player.x, player.y)
      .setAngle(isWalking ? this.push.x * 5 : 0)
      .setDepth(depthAt(player.y));
  }

  private drawPeople(floor: Floor): void {
    const { phase, stage, player, busy } = this.day;
    for (const { person, picture } of this.people) {
      const { speaker } = person;
      const isShouting = speaker !== undefined && shoutOf(this.day, speaker) !== undefined;
      const bob = isShouting ? Math.abs(Math.sin(this.ms / 110 + speaker)) * 6 : Math.sin(this.ms / 620 + person.x) * 0.8;
      picture.setVisible(person.floor === floor).setY(person.y - Math.max(0, bob));
    }
    const { x, y } = HR_PLACES[stage];
    this.hr.setVisible(floor === 0).setPosition(x, y).setDepth(depthAt(y));

    // Whoever is closest says something. People who stop the player go first.
    const near = this.people
      .filter(({ person }) => person.line && person.floor === floor && distance(person, player) < EARSHOT)
      .sort((a, b) => distance(a.person, player) - distance(b.person, player))[0]?.person;
    const chat = busy?.chatter;
    const at = chat ? chatterAt(chat, this.day.clockMs) : near;
    this.speech.say(phase === 'walking' ? (chat?.line ?? near?.line) : undefined);
    if (!at) return;
    const { scrollX, scrollY, width } = this.cameras.main;
    const side = this.speech.width / 2 + 10;
    // Never under the bar at the top, or off the screen.
    this.speech.setPosition(
      Phaser.Math.Clamp(at.x, scrollX + side, scrollX + width - side),
      Math.max(at.y - 82 - this.speech.height / 2, scrollY + 104 + this.speech.height / 2),
    );
  }

  /** The people who stop you, with the circle to stay out of. */
  private drawChatters(floor: Floor): void {
    const { clockMs, busy, phase } = this.day;
    const active = new Set(chattersNow(this.day).map(({ id }) => id));
    for (const chatter of CHATTERS) {
      const { picture, tag } = this.chatters.get(chatter.id)!;
      const isBusy = busy?.chatter?.id === chatter.id;
      const isShown = chatter.floor === floor && chatter.stages.includes(this.day.stage) && !this.isDemo;
      const { x, y } = chatterAt(chatter, clockMs);
      picture.setVisible(isShown).setPosition(x, y).setDepth(depthAt(y));
      tag.say(isShown && phase === 'walking' && active.has(chatter.id) ? chatter.name : undefined).setPosition(x, y - 76);
      if (!isShown || !(active.has(chatter.id) || isBusy)) continue;
      const beat = 0.5 + 0.5 * Math.sin(this.ms / 240);
      this.marks.fillStyle(COLOURS.coral, 0.2 + beat * 0.1).fillEllipse(x, y, CIRCLE.across * 2, CIRCLE.down * 2);
      this.marks.lineStyle(4, 0xd9532f, 0.9).strokeEllipse(x, y, CIRCLE.across * 2, CIRCLE.down * 2);
    }
    // Time running away, under the player's feet.
    if (!busy) return;
    const { x, y } = this.day.player;
    const total = BUSY_MS[busy.kind];
    this.marks.fillStyle(COLOURS.deep).fillRoundedRect(x - 34, y + 14, 68, 12, 6);
    this.marks.fillStyle(busy.kind === 'chat' ? COLOURS.coral : COLOURS.mint).fillRoundedRect(x - 32, y + 16, Math.max(8, 64 * (1 - busy.msLeft / total)), 8, 4);
  }

  /** Arrows on the floor that lead to the goal, and rings around the places to stand. */
  private drawWay(): void {
    const { player } = this.day;
    const goal = goalOf(this.day);
    const place = nextPlace(player, goal);
    const rings = [place, ...(canHaveChai(this.day) && player.floor === CHAI.floor ? [CHAI] : [])];
    const beat = (this.ms / 900) % 1;
    for (const { x, y } of rings) {
      for (const part of [beat, (beat + 0.5) % 1]) this.marks.lineStyle(5, COLOURS.yellow, 1 - part).strokeEllipse(x, y, 30 + part * 80, 20 + part * 52);
    }
    // Finding the way around people takes a while, so not in every frame.
    if (this.ms - this.pathAt > PATH_EVERY_MS) {
      this.path = wayToGoal(this.day, 24);
      this.pathAt = this.ms;
    }
    const { path } = this;
    let from: Point = player;
    for (let index = 3; index < path.length - 1; index += 4) {
      const spot = path[index]!;
      const wave = Math.max(0, Math.sin(this.ms / 170 - index * 0.25));
      this.drawArrow(spot, Math.atan2(spot.y - from.y, spot.x - from.x), 0.4 + wave * 0.6);
      from = spot;
    }
  }

  private drawArrow({ x, y }: Point, angle: number, alpha: number): void {
    const corner = (turn: number, far: number) => ({ x: x + Math.cos(angle + turn) * far, y: y + Math.sin(angle + turn) * far * 0.8 });
    const arrow = [corner(0, 14), corner(2.2, 15), corner(Math.PI, 3), corner(-2.2, 15)];
    this.marks.fillStyle(COLOURS.deep, alpha * 0.4).fillPoints(arrow.map((spot) => ({ x: spot.x + 2, y: spot.y + 3 })), true);
    this.marks.fillStyle(COLOURS.yellow, alpha).fillPoints(arrow, true);
  }
}

function closer(from: Point, to: Point, part: number): Point {
  const step = Math.min(1, part);
  const next = { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step };
  return Math.hypot(next.x, next.y) < 0.02 ? { x: 0, y: 0 } : next;
}
