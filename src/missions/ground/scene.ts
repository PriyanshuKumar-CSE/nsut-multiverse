import type Phaser from 'phaser';
import { currentPlayer } from '../../core/current-player';
import { COLOURS, css } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { SportCard } from './card';
import { SideButtons, TrackButtons, type SideWords } from './controls';
import type { Cricket, Side } from './cricket';
import { CricketView } from './cricket-view';
import { FootballView } from './football-view';
import { newMatchDay, play, score, skipCard, tick, titleFor, type MatchDay } from './logic';
import { avatarFromBehind } from './people';
import { HUD_DEPTH } from './scenery';
import { Sounds } from './sounds';
import { TrackView } from './track-view';

const DIVES: SideWords = { [-1]: '← Dive left', 0: 'Stay centre', 1: 'Dive right →' };
/** Pixels. A finger that moves up this much is a power shot, and one that moves this much in any other way is a swipe to that side. */
const SWIPE = { up: 34, any: 22 } as const;
/** Taps left of the first and right of the second are for that side. */
const SIDES_FROM = { left: 370, right: 590 } as const;

export class GroundScene extends MissionScene {
  private day!: MatchDay;
  private avatar!: AvatarId;
  private player!: Phaser.GameObjects.Sprite;
  private sounds!: Sounds;
  private cricketView?: CricketView;
  private footballView?: FootballView;
  private trackView?: TrackView;
  private sideButtons?: SideButtons;
  private trackButtons?: TrackButtons;
  private card?: SportCard;
  private message!: Phaser.GameObjects.Text;
  /** The next hit is a power shot. */
  private hasPower!: boolean;
  /** Where a finger went down on the ground, in cricket. */
  private touch?: { id: number; x: number; y: number; ballAge?: number };

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.day = newMatchDay(this.startStage, this.isDemo, Math.random);
    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.hasPower = false;
    this.touch = this.card = undefined;
    this.cricketView = this.footballView = this.trackView = undefined;
    this.sideButtons = this.trackButtons = undefined;
    this.sounds = new Sounds(this);
    this.cameras.main.setBackgroundColor(0x6aa65f);

    this.player = this.add.sprite(0, 0, avatarFromBehind(this, this.avatar, 'standing')).setOrigin(0.5, 70 / 78);
    this.setPlayer(this.player); // for Potato Mode
    this.message = addText(this, SCREEN.width / 2, 166, '', { size: 44, isHeading: true, align: 'center' })
      .setOrigin(0.5)
      .setStroke(css(COLOURS.deep), 9)
      .setDepth(HUD_DEPTH + 10);
    this.addKeys();
    this.addFingers();
    this.beginStage();
    this.draw(0);
  }

  // delta stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.day.status !== 'playing') return;
    const seconds = delta / 1000;
    this.change(tick(this.day, seconds, this.trackButtons?.read()));
    if (this.day.status === 'playing') this.draw(seconds);
  }

  // ---- What the player does ----

  private addKeys(): void {
    // Phaser sends a press again if another key moves in the same frame, which happens on slow computers.
    const used = new WeakSet<KeyboardEvent>();
    const onKey = (names: string[], action: () => void) => {
      for (const name of names) {
        this.input.keyboard?.addKey(name).on('down', (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
          // A key still held after a Random Event isn't a new press.
          if (used.has(event) || event.repeat) return;
          used.add(event);
          action();
        });
      }
    };
    onKey(['LEFT', 'A'], () => this.playSide(-1));
    onKey(['SPACE'], () => this.playSide(0));
    onKey(['RIGHT', 'D'], () => this.playSide(1));
    onKey(['UP', 'W'], () => this.readyPower());
    onKey(['ENTER'], () => this.closeCard());
  }

  private addFingers(): void {
    this.input.on('pointerdown', (finger: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length) return;
      const { now } = this.day;
      if (now.sport === 'cricket') this.touch = { id: finger.id, x: finger.x, y: finger.y, ballAge: now.phase === 'live' ? now.age : undefined };
      else this.playSide(sideAt(finger.x));
    });
    this.input.on('pointermove', (finger: Phaser.Input.Pointer) => {
      const { touch } = this;
      if (!touch || touch.id !== finger.id || !finger.isDown || touch.y - finger.y <= SWIPE.up) return;
      this.touch = undefined;
      this.playSide(swipedTo(touch, finger), true);
    });
    this.input.on('pointerup', (finger: Phaser.Input.Pointer) => {
      const { touch } = this;
      if (!touch || touch.id !== finger.id) return;
      this.touch = undefined;
      // It is still down when a Random Event takes over, and that isn't a tap.
      if (finger.isDown) return;
      const isSwipe = Math.hypot(finger.x - touch.x, finger.y - touch.y) >= SWIPE.any;
      if (isSwipe) this.playSide(swipedTo(touch, finger));
      // A tap counts from when the finger went down, like a button.
      else this.playSide(sideAt(touch.x), this.hasPower, touch.ballAge);
    });
    this.input.on('pointerupoutside', () => {
      this.touch = undefined;
    });
  }

  private playSide(side: Side, isPower = this.hasPower, ballAge?: number): void {
    const before = this.day;
    this.change(play(before, side, isPower, ballAge));
    const { now } = this.day;
    if (now.sport === 'football' && now !== before.now) this.sounds.play('dive');
  }

  private readyPower(): void {
    const { now } = this.day;
    if (now.sport === 'cricket' && (now.phase === 'ready' || now.phase === 'live')) this.hasPower = true;
  }

  private closeCard(): void {
    if (this.day.now.phase === 'card') this.change(skipCard(this.day));
  }

  // ---- What happens then ----

  private change(next: MatchDay): void {
    const before = this.day;
    if (next === before) return;
    this.day = next;
    if (next.status !== 'playing') {
      this.end();
      return;
    }
    if (next.stage !== before.stage) {
      this.beginStage();
      return;
    }
    const { now } = next;
    if (now.sport === 'track' && before.now.sport === 'track') this.onTrack(before.now, now);
    if (now.phase === before.now.phase) return;
    this.hasPower = now.phase === 'live' && this.hasPower;
    if (now.phase === 'card') this.showCard();
    else this.hideCard();
    if (now.phase !== 'after') return;
    this.touch = undefined;
    this.onResult(now);
  }

  private onTrack(before: Extract<MatchDay['now'], { sport: 'track' }>, now: typeof before): void {
    if (now.streak > before.streak) this.sounds.coin(now.streak);
    if (before.slowFor <= 0 && now.slowFor > 0) {
      this.sounds.play('stall');
      this.cameras.main.shake(150, 0.006);
    }
    if (now.phase === 'live' && now.messageFor > before.messageFor) this.say(now.message, now.slowFor <= 0, now.messageFor);
  }

  private onResult(now: MatchDay['now']): void {
    const isGood = now.sport === 'cricket' ? (now.shot?.runs ?? 0) > 0 : now.sport === 'football' ? now.isSaved : now.hasWon;
    this.sounds.play(isGood ? 'hit' : 'miss');
    const words = now.sport === 'cricket' ? (now.shot?.message ?? '') : now.message;
    this.say(words, isGood, 1.2);
  }

  /** Big words that pop up and go away. */
  private say(words: string, isGood: boolean, seconds: number): void {
    this.tweens.killTweensOf(this.message);
    this.message.setText(words).setColor(css(isGood ? COLOURS.mint : COLOURS.coral)).setAlpha(1).setScale(0.7);
    this.tweens.add({ targets: this.message, scale: 1, duration: 130, ease: 'Back.out' });
    this.tweens.add({ targets: this.message, alpha: 0, delay: seconds * 1000 - 100, duration: 100 });
  }

  private beginStage(): void {
    const { day, player, avatar } = this;
    this.stageStarted(day.stage);
    this.cricketView?.destroy();
    this.footballView?.destroy();
    this.sideButtons?.destroy();
    this.cricketView = this.footballView = this.sideButtons = undefined;
    this.touch = undefined;
    this.hasPower = false;
    player.setAngle(0);
    if (day.stage === 1) this.cricketView = new CricketView(this, player, avatar);
    if (day.stage === 2) this.footballView = new FootballView(this, player, avatar);
    if (day.stage === 3) {
      this.trackView = new TrackView(this, player, avatar);
      this.trackButtons = new TrackButtons(this);
    } else this.sideButtons = new SideButtons(this, (side) => this.playSide(side));
    this.showCard();
  }

  private showCard(): void {
    this.hideCard();
    const { avatar, isDemo } = this;
    this.card = new SportCard(this, this.day.now, { avatar, isDemo, onClose: () => this.closeCard() });
  }

  private hideCard(): void {
    this.card?.destroy();
    this.card = undefined;
  }

  private end(): void {
    this.finish({
      outcome: this.day.status === 'won' ? 'win' : 'lose',
      score: score(this.day),
      titleId: titleFor(this.day),
      reason: this.day.reason,
    });
  }

  private draw(seconds: number): void {
    const { now } = this.day;
    if (now.sport === 'cricket') {
      this.cricketView?.draw(now, seconds, this.hasPower);
      this.sideButtons?.show(hitWords(now, this.hasPower), now.phase === 'ready' || now.phase === 'live' ? now.ball.line : undefined);
    } else if (now.sport === 'football') {
      this.footballView?.draw(now, seconds);
      this.sideButtons?.show(DIVES);
    } else this.trackView?.draw(now, seconds);
  }
}

interface Spot {
  readonly x: number;
  readonly y: number;
}

function swipedTo(from: Spot, to: Spot): Side {
  const across = to.x - from.x;
  return Math.abs(across) > Math.max(18, Math.abs(to.y - from.y) * 0.38) ? (Math.sign(across) as Side) : 0;
}

const sideAt = (x: number): Side => (x < SIDES_FROM.left ? -1 : x > SIDES_FROM.right ? 1 : 0);

function hitWords({ blocked, chase, phase }: Cricket, hasPower: boolean): SideWords {
  const what = hasPower ? 'POWER' : 'Hit';
  const isBlocked = (side: Side) => side === blocked && blocked !== 0 && phase !== 'card';
  const who = chase === 1 ? 'DOG' : 'FOOTBALL';
  return {
    [-1]: isBlocked(-1) ? `✕ ${who}` : `← ${what} left`,
    0: `↑ ${what} straight`,
    1: isBlocked(1) ? `✕ ${who}` : `${what} right →`,
  };
}
