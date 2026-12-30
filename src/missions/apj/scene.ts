import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { addMovement } from '../../core/movement';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { isOnStairs, type Spot } from './building';
import { CampusMap } from './campus-map';
import { ExcusePanel } from './excuse-panel';
import { Hud } from './hud';
import { act, actionHere, answer, newHeist, score, sitOrStand, throwPlane, tick, titleFor, type Heist } from './logic';
import { loadPictures, onPicture } from './pictures';
import { Sounds } from './sounds';
import { StageSet, viewOf } from './stage-set';

const STAGE_NAMES = {
  1: ['STAGE 1', 'Take the chits from APJ 1 and APJ 10'],
  2: ['STAGE 2', 'APJ 7. Two examiners are watching'],
  3: ['STAGE 3', 'APJ 11, then run to the bus'],
} as const;
/** Over the thumbstick, which is at 1000. */
const OVERLAY = 1100;
const BANNER = 1050;
const STEP_EVERY = { floor: 0.239, stairs: 0.181 } as const;

export class ApjScene extends MissionScene {
  private heist!: Heist;
  private direction!: () => Phaser.Math.Vector2;
  private set!: StageSet;
  private hud!: Hud;
  private map!: CampusMap;
  private excuse!: ExcusePanel;
  private sounds!: Sounds;
  private view!: Spot;

  // Seconds until each sound may play again.
  private nextStep!: number;
  private nextBeat!: number;
  private nextAlert!: number;
  private wasSeen!: boolean;

  preload(): void {
    loadPictures(this);
  }

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.heist = newHeist(this.startStage, this.isDemo, Math.random);
    this.nextStep = this.nextBeat = this.nextAlert = 0;
    this.wasSeen = false;
    this.sounds = new Sounds(this);
    this.cameras.main.setBackgroundColor(0x12242c);

    this.set = new StageSet(this);
    this.setPlayer(this.set.player); // for Potato Mode
    this.direction = addMovement(this);
    this.hud = new Hud(this, {
      onAct: () => this.act(),
      onSit: () => this.sit(),
      onThrow: () => this.throwPlane(),
      onMap: () => this.toggleMap(),
    });
    this.excuse = new ExcusePanel(this, (choice) => this.answer(choice)).setScrollFactor(0, 0, true).setDepth(OVERLAY);
    this.map = new CampusMap(this, () => this.toggleMap()).setScrollFactor(0, 0, true).setDepth(OVERLAY).setVisible(false);
    this.addKeys();

    this.beginStage();
    this.look(Infinity);
    this.draw(0);
  }

  // delta stops while the Mission is paused.
  override update(_time: number, delta: number): void {
    if (this.heist.status !== 'playing' || this.map.visible) return;
    const seconds = delta / 1000;
    const { x, y } = this.direction();
    this.change(tick(this.heist, seconds, { x, z: y }));
    this.playSounds(seconds);
    this.look(seconds);
    this.draw(seconds);
  }

  private addKeys(): void {
    // Phaser sends a press again if another key moves in the same frame, which happens on slow computers.
    const used = new WeakSet<KeyboardEvent>();
    const onKey = (name: string, action: () => void) =>
      this.input.keyboard?.addKey(name).on('down', (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
        if (used.has(event)) return;
        used.add(event);
        action();
      });
    for (const name of ['E', 'ENTER']) onKey(name, () => this.act());
    onKey('F', () => this.sit());
    onKey('SPACE', () => this.throwPlane());
    onKey('M', () => this.toggleMap());
    ['ONE', 'TWO', 'THREE'].forEach((name, choice) => onKey(name, () => this.answer(choice)));
    ['NUMPAD_ONE', 'NUMPAD_TWO', 'NUMPAD_THREE'].forEach((name, choice) => onKey(name, () => this.answer(choice)));
  }

  // ---- What the player does ----

  private get isBusy(): boolean {
    return this.map.visible || this.heist.excuse !== undefined || this.heist.status !== 'playing';
  }

  private act(): void {
    if (this.isBusy) return;
    const kind = actionHere(this.heist)?.kind;
    if (kind === 'chit' || kind === 'chai') this.sounds.paper();
    else if (kind === 'sit' || kind === 'stand') this.sounds.seat();
    this.change(act(this.heist));
  }

  private sit(): void {
    if (this.isBusy) return;
    const before = this.heist;
    this.change(sitOrStand(before));
    if (this.heist.seat !== before.seat) this.sounds.seat();
  }

  private throwPlane(): void {
    if (this.isBusy) return;
    const before = this.heist;
    this.change(throwPlane(before));
    if (this.heist.planes < before.planes) this.sounds.plane();
  }

  private answer(choice: number): void {
    if (!this.heist.excuse || this.map.visible) return;
    if (choice === this.heist.excuse.good) this.sounds.good();
    this.change(answer(this.heist, choice));
  }

  private toggleMap(): void {
    if (!this.map.visible && this.isBusy) return;
    if (this.map.visible) this.map.setVisible(false);
    else this.map.show(this.heist);
  }

  // ---- What happens then ----

  private change(next: Heist): void {
    const before = this.heist;
    this.heist = next;
    if (next.guardCatches > before.guardCatches || next.classStrikes > before.classStrikes) {
      this.sounds.bad();
      this.cameras.main.shake(180, 0.006);
    }
    if (next.stage !== before.stage) this.beginStage();
    if (next.excuse && !before.excuse) this.sounds.question();
    if (next.place !== before.place) {
      this.sounds.door();
      this.look(Infinity);
    }
    if (next.status !== 'playing') this.end();
  }

  private end(): void {
    this.finish({
      outcome: this.heist.status === 'won' ? 'win' : 'lose',
      score: score(this.heist),
      titleId: titleFor(this.heist),
      reason: this.heist.reason,
    });
  }

  private beginStage(): void {
    const { stage } = this.heist;
    this.stageStarted(stage);
    const [name, goal] = STAGE_NAMES[stage];
    const words = [
      addText(this, 0, -14, this.isDemo ? 'CHIT HAPPENS' : name, { size: 32, colour: COLOURS.yellow, isHeading: true }).setOrigin(0.5),
      addText(this, 0, 18, goal, { size: 18 }).setOrigin(0.5),
    ];
    const back = this.add.graphics().fillStyle(COLOURS.deep, 0.94).fillRoundedRect(-200, -39, 400, 78, 14);
    const banner = this.add.container(SCREEN.width / 2, 104, [back, ...words]).setScrollFactor(0, 0, true).setDepth(BANNER);
    this.tweens.add({ targets: banner, alpha: 0, delay: 2600, duration: 400, onComplete: () => banner.destroy() });
  }

  // ---- Drawing ----

  /** Moves the view after the player, a little behind them. */
  private look(seconds: number): void {
    const aim = viewOf(this.heist);
    const share = Math.min(1, seconds * 8);
    this.view = share === 1 ? aim : { x: this.view.x + (aim.x - this.view.x) * share, z: this.view.z + (aim.z - this.view.z) * share };
    const { x, y } = onPicture(this.view, this.heist.place, aim.up);
    this.cameras.main.setScroll(Math.round(x - SCREEN.width / 2), Math.round(y - SCREEN.height / 2));
  }

  private draw(seconds: number): void {
    this.set.draw(this.heist, seconds);
    this.hud.draw(this.heist);
    this.excuse.show(this.heist);
  }

  private playSounds(seconds: number): void {
    const { alarm, excuse, isWalking, place, x, seenBy } = this.heist;
    if (excuse) return;
    this.nextStep -= seconds;
    this.nextBeat -= seconds;
    this.nextAlert -= seconds;
    if (seenBy && !this.wasSeen && this.nextAlert <= 0) {
      this.sounds.spotted();
      this.nextAlert = 1.1;
    }
    this.wasSeen = seenBy !== undefined;
    if (alarm > 0.12 && this.nextBeat <= 0) {
      this.sounds.heartbeat(alarm);
      this.nextBeat = 0.86 - 0.48 * alarm;
    }
    if (isWalking && this.nextStep <= 0) {
      const onStairs = place === undefined && isOnStairs(x);
      this.sounds.step(onStairs);
      this.nextStep = onStairs ? STEP_EVERY.stairs : STEP_EVERY.floor;
    }
  }
}
