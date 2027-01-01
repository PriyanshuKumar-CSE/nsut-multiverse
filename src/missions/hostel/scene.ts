import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { avatarBack } from '../../core/avatar-back';
import { currentPlayer } from '../../core/current-player';
import { FONTS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { ISO_ORIGIN_X, isoBoxFaces, isoPoint, isoRectPoints, isoWallPoints, isoX, isoY, shadeColor, type IsoPoint } from './iso';
import { addMovement } from '../../core/movement';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  createInitialState,
  NOISE_MAX,
  PLUG_POINT,
  ROOM_BOUNDS,
  STAGE1_CREAKY_TILES,
  STAGE1_OBSTACLES,
  stepGame,
  type HostelGameState,
  type Rect,
  type StageNumber,
} from './logic';

const WALL_HEIGHT = 84;
const BANNER_MS = 4000;

/** Furniture is drawn from the back of the room to the front. */
const depthOfFurniture = (piece: Rect): number => piece.x + piece.w / 2 + piece.y + piece.h / 2;

/** Where something small stands between the furniture: in front of all it has passed, and behind the rest. */
function depthInRoom(x: number, y: number): number {
  const passed = STAGE1_OBSTACLES.filter((piece) => x >= piece.x + piece.w || y >= piece.y + piece.h);
  const ahead = STAGE1_OBSTACLES.filter((piece) => !passed.includes(piece));
  const nearest = Math.min(...ahead.map(depthOfFurniture));
  return Math.min(Math.max(1, ...passed.map(depthOfFurniture)) + 1, nearest - 1);
}

interface MateSlotUI {
  slotIndex: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
  lineText: Phaser.GameObjects.Text;
  barBg: Phaser.GameObjects.Rectangle;
  barFill: Phaser.GameObjects.Rectangle;
  urgentBadge: Phaser.GameObjects.Text;
  hitZone: Phaser.GameObjects.Zone;
}

class HostelSoundFX {
  private ctx: AudioContext | null = null;
  private lastCreakMs = 0;
  private lastStepMs = 0;
  private lastWhistleMs = 0;
  private boilGain: GainNode | null = null;
  private boilOsc: OscillatorNode | null = null;

  private ensureContext(): AudioContext | null {

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playCreak(sceneTimeMs: number): void {
    if (sceneTimeMs - this.lastCreakMs < 320) return;
    this.lastCreakMs = sceneTimeMs;
    this.playTone(170, 0.16, 'sawtooth', 0.07, 92);
  }

  public playPickup(): void {
    this.playTone(520, 0.09, 'triangle', 0.09, 780);
  }

  public playStageClear(): void {
    this.playTone(440, 0.12, 'triangle', 0.09, 660);
    this.playTone(660, 0.18, 'triangle', 0.08, 880);
  }

  public playFootstep(sceneTimeMs: number, intense: boolean): void {
    const interval = intense ? 280 : 480;
    if (sceneTimeMs - this.lastStepMs < interval) return;
    this.lastStepMs = sceneTimeMs;
    this.playTone(intense ? 115 : 85, 0.09, 'sine', intense ? 0.12 : 0.06, 42);
  }

  public playWhistle(sceneTimeMs: number): void {
    if (sceneTimeMs - this.lastWhistleMs < 240) return;
    this.lastWhistleMs = sceneTimeMs;
    this.playTone(1420, 0.2, 'sawtooth', 0.08, 1850);
  }

  public playDoorKnock(): void {
    this.playTone(140, 0.11, 'square', 0.11, 70);
  }

  public playDoorOpen(): void {
    this.playTone(260, 0.24, 'sawtooth', 0.09, 130);
  }

  public playMateFed(): void {
    this.playTone(580, 0.1, 'sine', 0.08, 920);
  }

  public playMateShout(): void {
    this.playTone(320, 0.28, 'sawtooth', 0.11, 680);
  }

  public setBoilingLoop(active: boolean): void {
    if (!active) {
      if (this.boilOsc) {
        try {
          this.boilOsc.stop();
          this.boilOsc.disconnect();
        } catch {
          // ignore
        }
        this.boilOsc = null;
      }
      if (this.boilGain) {
        try {
          this.boilGain.disconnect();
        } catch {
          // ignore
        }
        this.boilGain = null;
      }
      return;
    }

    if (this.boilOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(112, ctx.currentTime);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.boilOsc = osc;
    this.boilGain = gain;
  }

  public pause(): void {
    this.setBoilingLoop(false);
  }

  public destroy(): void {
    this.setBoilingLoop(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export class HostelScene extends MissionScene {
  // IMPORTANT: No constructor per MissionScene rules!

  private gameState!: HostelGameState;
  private movement!: () => Phaser.Math.Vector2;
  private sfx!: HostelSoundFX;
  private finishedEmitted = false;
  private sceneClockMs = 0;

  // Input flags (reset safely on pause/resume)
  private spaceKey?: Phaser.Input.Keyboard.Key;
  private shiftKey?: Phaser.Input.Keyboard.Key;
  private keyH?: Phaser.Input.Keyboard.Key;
  private digitKeys: Phaser.Input.Keyboard.Key[] = [];
  /** The finger or mouse that holds the big button. */
  private holdingPointer: number | undefined;
  private bannerTimer?: Phaser.Time.TimerEvent;
  private avatar: AvatarId = DEFAULT_AVATAR;
  private queuedFeedSlot: number | null = null;

  // Shared HUD objects
  private hudStageText!: Phaser.GameObjects.Text;
  private hudObjectiveText!: Phaser.GameObjects.Text;
  private hudTimerText!: Phaser.GameObjects.Text;
  private hudNoiseFill!: Phaser.GameObjects.Rectangle;
  private hudNoisePeakMark!: Phaser.GameObjects.Rectangle;
  private hudNoiseText!: Phaser.GameObjects.Text;
  private bannerContainer!: Phaser.GameObjects.Container;
  private bannerBack!: Phaser.GameObjects.Rectangle;
  private bannerText!: Phaser.GameObjects.Text;

  // Active stage container (cleared cleanly between stages)
  private stageLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private playerSprite: Phaser.GameObjects.Sprite | null = null;

  // Stage 1 refs
  private s1Glow!: Phaser.GameObjects.Ellipse;
  private s1ChecklistText!: Phaser.GameObjects.Text;
  private s1ItemContainers: Map<string, Phaser.GameObjects.Container> = new Map();
  private s1PlugContainer!: Phaser.GameObjects.Container;
  private s1PlugRing!: Phaser.GameObjects.Ellipse;
  private s1CreakHighlight!: Phaser.GameObjects.Graphics;
  private s1CreakHintText!: Phaser.GameObjects.Text;

  // Stage 2 refs
  private s2WardenIcon!: Phaser.GameObjects.Container;
  private s2StepIcons: Phaser.GameObjects.Text[] = [];
  private s2PatrolBadgeBg!: Phaser.GameObjects.Rectangle;
  private s2PatrolBadgeText!: Phaser.GameObjects.Text;
  private s2ProximityFill!: Phaser.GameObjects.Rectangle;
  private s2KettleGroup!: Phaser.GameObjects.Container;
  private s2CoilGlow!: Phaser.GameObjects.Arc;
  private s2BoilFill!: Phaser.GameObjects.Rectangle;
  private s2BoilText!: Phaser.GameObjects.Text;
  private s2WhistleText!: Phaser.GameObjects.Text;
  private s2ActionBtnBg!: Phaser.GameObjects.Rectangle;
  private s2ActionBtnText!: Phaser.GameObjects.Text;
  private s2SteamTimer = 0;

  // Stage 3 refs
  private s3DoorPanel!: Phaser.GameObjects.Rectangle;
  private s3DoorCone!: Phaser.GameObjects.Triangle;
  private s3DoorStatusBg!: Phaser.GameObjects.Rectangle;
  private s3DoorStatusText!: Phaser.GameObjects.Text;
  private s3DoorCountdownFill!: Phaser.GameObjects.Rectangle;
  private s3KettleNormal!: Phaser.GameObjects.Container;
  private s3KettleBlanket!: Phaser.GameObjects.Container;
  private s3ActionBtnBg!: Phaser.GameObjects.Rectangle;
  private s3ActionBtnText!: Phaser.GameObjects.Text;
  private s3MatesFedText!: Phaser.GameObjects.Text;
  private s3MateSlots: MateSlotUI[] = [];

  public create(): void {
    this.finishedEmitted = false;
    this.sceneClockMs = 0;
    this.holdingPointer = undefined;
    this.queuedFeedSlot = null;
    this.playerSprite = null;
    this.s1ItemContainers = new Map();
    this.s2StepIcons = [];
    this.s3MateSlots = [];

    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.generateRuntimeTextures();

    this.sfx = new HostelSoundFX();
    this.gameState = createInitialState({ isDemo: this.isDemo, startStage: this.startStage });

    this.cameras.main.setBackgroundColor('#0b1f24');

    // Layers
    this.stageLayer = this.add.container(0, 0).setDepth(10);
    this.fxLayer = this.add.container(0, 0).setDepth(500);

    // Unified movement helper (Arrow keys / WASD + touch thumbstick)
    this.movement = addMovement(this);

    this.setupKeyboardInput();
    this.buildSharedHud();
    this.buildBanner();

    // Listen everywhere, because the finger may slide off the button before it lifts.
    const letGo = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.id === this.holdingPointer) this.holdingPointer = undefined;
    };
    this.input.on('pointerup', letGo);
    this.input.on('pointerupoutside', letGo);

    // Pause / Resume / Shutdown lifecycle handlers for Random Events & clean restarts
    const onPause = (): void => {
      this.holdingPointer = undefined;
      this.queuedFeedSlot = null;
      this.sfx.pause();
      if (this.input.keyboard) {
        this.input.keyboard.resetKeys();
      }
    };

    const onResume = (): void => {
      this.holdingPointer = undefined;
      this.queuedFeedSlot = null;
      if (this.input.keyboard) {
        this.input.keyboard.resetKeys();
      }
    };

    const onShutdown = (): void => {
      this.events.off(Phaser.Scenes.Events.PAUSE, onPause);
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.sfx.destroy();
      this.holdingPointer = undefined;
      this.queuedFeedSlot = null;
    };

    this.events.on(Phaser.Scenes.Events.PAUSE, onPause);
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, onShutdown);

    // Start initial stage (1 normally, 2 in Demo Mode)
    this.enterStage(this.gameState.stage);
  }

  public override update(_time: number, delta: number): void {
    if (!this.gameState || this.finishedEmitted) return;

    // Clamp delta so Random Event pause/resume or tab switch never causes a time jump
    const clampedMs = Math.min(Math.max(delta, 0), 100);
    this.sceneClockMs += clampedMs;
    const dt = clampedMs / 1000;

    const prevStage = this.gameState.stage;

    const screenVec =
      this.gameState.stage === 1 ? this.movement() : { x: 0, y: 0 };
    // Iso projection: screen-space input -> room-space movement axes
    const moveVec = { x: (screenVec.x + screenVec.y) / Math.SQRT2, y: (screenVec.y - screenVec.x) / Math.SQRT2 };
    const holdKey =
      Boolean(this.spaceKey?.isDown) ||
      (this.gameState.stage === 3 &&
        (Boolean(this.shiftKey?.isDown) || Boolean(this.keyH?.isDown)));
    const holdAction = this.holdingPointer !== undefined || holdKey;

    const feedSlot = this.queuedFeedSlot;
    this.queuedFeedSlot = null;

    this.gameState = stepGame(
      this.gameState,
      {
        moveX: moveVec.x,
        moveY: moveVec.y,
        holdAction,
        feedSlot,
      },
      dt,
    );

    this.processStepEvents();

    // Handle stage advancement
    if (this.gameState.status === 'playing' && this.gameState.stage !== prevStage) {
      this.enterStage(this.gameState.stage);
    }

    this.renderHud();

    if (this.gameState.stage === 1) {
      this.renderStage1(dt);
    } else if (this.gameState.stage === 2) {
      this.renderStage2(dt);
    } else {
      this.renderStage3(dt);
    }

    // Finish mission once on win or loss
    if (this.gameState.status !== 'playing' && !this.finishedEmitted) {
      this.finishedEmitted = true;
      this.sfx.pause();
      this.finish({
        outcome: this.gameState.outcome ?? 'lose',
        score: this.gameState.score,
        titleId: this.gameState.titleId ?? 'hungry',
        reason: this.gameState.reason,
      });
    }
  }

  private generateRuntimeTextures(): void {
    // Electric Kettle sprite
    if (!this.textures.exists('hostel-kettle')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xfff5dc, 1);
      g.fillRoundedRect(8, 10, 26, 26, 5);
      g.lineStyle(2, 0x0b1f24, 1);
      g.strokeRoundedRect(8, 10, 26, 26, 5);
      g.fillStyle(0x1d4a53, 1);
      g.fillRect(10, 6, 22, 6);
      // Handle
      g.lineStyle(4, 0x12333a, 1);
      g.strokeRoundedRect(32, 14, 8, 16, 4);
      // Red power dot
      g.fillStyle(0xef4444, 1);
      g.fillCircle(21, 28, 3);
      g.generateTexture('hostel-kettle', 44, 40);
      g.destroy();
    }

    // Maggi Packet sprite (iconic yellow & red)
    if (!this.textures.exists('hostel-maggi')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffcb40, 1);
      g.fillRoundedRect(4, 6, 32, 28, 5);
      g.lineStyle(2, 0x713f12, 1);
      g.strokeRoundedRect(4, 6, 32, 28, 5);
      g.fillStyle(0xdc2626, 1);
      g.fillRoundedRect(8, 13, 24, 12, 3);
      g.generateTexture('hostel-maggi', 40, 40);
      g.destroy();
    }

    // Water Bottle sprite
    if (!this.textures.exists('hostel-water')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x38bdf8, 1);
      g.fillRoundedRect(11, 10, 18, 26, 5);
      g.lineStyle(2, 0x0c4a6e, 1);
      g.strokeRoundedRect(11, 10, 18, 26, 5);
      g.fillStyle(0x0284c7, 1);
      g.fillRect(14, 4, 12, 6);
      g.fillStyle(0xe0f2fe, 0.8);
      g.fillRect(14, 16, 12, 8);
      g.generateTexture('hostel-water', 40, 40);
      g.destroy();
    }
  }

  private setupKeyboardInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;

    this.spaceKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.shiftKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyH = kb.addKey(Phaser.Input.Keyboard.KeyCodes.H);

    this.digitKeys = [
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
    ];

    this.digitKeys.forEach((key, idx) => {
      key.on('down', () => {
        if (this.gameState.stage === 3 && this.gameState.status === 'playing') {
          this.queuedFeedSlot = idx;
        }
      });
    });
  }

  private buildSharedHud(): void {
    // Top bar background (0..70px)
    const hudBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 34, CANVAS_WIDTH, 68, 0x0b1f24, 0.96)
      .setDepth(800);
    const hudLine = this.add
      .rectangle(CANVAS_WIDTH / 2, 68, CANVAS_WIDTH, 2, 0x1d4a53, 1)
      .setDepth(801);
    void hudBg;
    void hudLine;

    this.hudStageText = this.add
      .text(20, 12, 'STAGE 1 / 3', {
        fontFamily: FONTS.body,
        fontSize: '15px',
        color: '#ffcb40',
      })
      .setDepth(810);

    this.hudObjectiveText = this.add
      .text(20, 36, 'Collect Kettle, Maggi & Water — avoid CREAKY tiles!', {
        fontFamily: FONTS.body,
        fontSize: '14px',
        color: '#fff5dc',
      })
      .setDepth(810);

    // Timer block (center-right)
    this.add
      .text(566, 12, 'TIME LEFT', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#a9c8c6',
      })
      .setDepth(810);

    this.hudTimerText = this.add
      .text(566, 28, '35.0s', {
        fontFamily: FONTS.body,
        fontSize: '24px',
        color: '#fff5dc',
      })
      .setDepth(810);

    // Noise Meter (top-right, accessible text + bar + peak marker)
    this.hudNoiseText = this.add
      .text(692, 12, 'NOISE: 0 / 100 · QUIET', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#7aeacd',
      })
      .setDepth(810);

    this.add
      .rectangle(816, 44, 248, 20, 0x12333a, 1)
      .setStrokeStyle(2, 0x2c6470)
      .setDepth(809);

    this.hudNoiseFill = this.add
      .rectangle(694, 44, 0, 16, 0x10b981, 1)
      .setOrigin(0, 0.5)
      .setDepth(810);

    this.hudNoisePeakMark = this.add
      .rectangle(694, 44, 3, 22, 0xffe08a, 0.9)
      .setOrigin(0.5)
      .setDepth(811);
  }

  private buildBanner(): void {
    this.bannerContainer = this.add
      .container(CANVAS_WIDTH / 2, 106)
      .setDepth(920)
      .setVisible(false);

    this.bannerBack = this.add
      .rectangle(0, 0, 700, 44, 0x0b1f24, 0.94)
      .setStrokeStyle(2, 0xffcb40, 1);

    this.bannerText = this.add
      .text(0, 0, '', {
        fontFamily: FONTS.body,
        fontSize: '16px',
        color: '#fff5dc',
      })
      .setOrigin(0.5);

    this.bannerContainer.add([this.bannerBack, this.bannerText]);
  }

  /** `y` and `width` keep it off whatever matters in this stage. */
  private showBanner(message: string, { y, width }: { y: number; width: number }): void {
    this.bannerText.setText(message).setAlign('center').setWordWrapWidth(width - 30);
    this.bannerBack.setSize(width, this.bannerText.height + 24).setOrigin(0.5);
    this.bannerContainer.setY(y);
    this.bannerContainer.setVisible(true);
    this.bannerContainer.setAlpha(1);

    this.bannerTimer?.remove();
    this.bannerTimer = this.time.delayedCall(BANNER_MS, () => this.bannerContainer.setVisible(false));
  }

  private spawnFloatingText(x: number, y: number, text: string, color = '#ffe08a'): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: FONTS.body,
        fontSize: '15px',
        color,
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(700);

    this.fxLayer.add(label);

    this.tweens.add({
      targets: label,
      y: y - 36,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private enterStage(stage: StageNumber): void {
    this.holdingPointer = undefined;
    this.queuedFeedSlot = null;
    this.sfx.setBoilingLoop(false);

    this.stageLayer.removeAll(true);
    this.fxLayer.removeAll(true);
    this.s1ItemContainers.clear();
    this.s2StepIcons = [];
    this.s3MateSlots = [];

    // Notify core
    this.stageStarted(stage);

    // Movement already gated to Stage 1 at the update() call site

    if (stage === 1) {
      this.buildStage1();
      this.showBanner('2 AM HOSTEL: Grab Kettle, Maggi & Water — then Plug In!', { y: 106, width: 560 });
    } else if (stage === 2) {
      this.buildStage2();
      const msg = this.isDemo
        ? 'Hold SPACE or the button to boil. Stop when the warden comes!'
        : 'STAGE 1 CLEAR! Now hold SPACE or the button to boil. Stop when the warden comes!';
      this.showBanner(msg, { y: 236, width: 700 });
    } else {
      this.buildStage3();
      this.showBanner('MAGGI READY! Tap mates to share (or 1-4). Hold SPACE or the button to hide!', { y: 216, width: 400 });
    }
  }

  private paintRoom(): Phaser.GameObjects.GameObject[] {
    const r = ROOM_BOUNDS;
    const corner = { x: r.x, y: r.y };
    const room = this.add.graphics();
    const fill = (colour: number, points: IsoPoint[], edge?: number): void => {
      room.fillStyle(colour, 1).fillPoints(points, true);
      if (edge !== undefined) room.lineStyle(2, edge, 1).strokePoints(points, true);
    };

    // Walls along the two far edges, and a strip at the bottom of each
    const ends = [{ x: r.x + r.w, y: r.y }, { x: r.x, y: r.y + r.h }];
    for (const [i, end] of ends.entries()) {
      fill([0x2c6470, 0x245561][i]!, isoWallPoints(corner, end, WALL_HEIGHT), 0x12333a);
      fill([0x1d4a53, 0x183f48][i]!, isoWallPoints(corner, end, 9));
      fill(0xa9c8c6, isoWallPoints(corner, end, WALL_HEIGHT, WALL_HEIGHT - 4));
    }

    // Floor tiles, and moonlight from the window
    fill(0x29525c, isoRectPoints(r.x, r.y, r.w, r.h), 0x12333a);
    const TILE = 52;
    for (let x = 0; x * TILE < r.w; x++) {
      for (let y = 0; y * TILE < r.h; y++) {
        if ((x + y) % 2) continue;
        const [left, top] = [x * TILE, y * TILE];
        fill(0x2f5c66, isoRectPoints(r.x + left, r.y + top, Math.min(TILE, r.w - left), Math.min(TILE, r.h - top)));
      }
    }
    room.fillStyle(0xfff5dc, 0.1).fillPoints([isoPoint(600, r.y), isoPoint(690, r.y), isoPoint(560, 400), isoPoint(430, 400)], true);

    // Window with the moon, the corridor door, and a poster
    const onWall = (from: number, to: number, high: number, low: number) =>
      isoWallPoints({ x: from, y: r.y }, { x: to, y: r.y }, high, low);
    fill(0x0b1f24, onWall(600, 690, 64, 26), 0xa9c8c6);
    const moon = isoPoint(660, r.y, 50);
    room.fillStyle(0xfff5dc, 1).fillCircle(moon.x, moon.y, 7);
    fill(0x8a5230, onWall(309, 391, 62, 0), 0xffcb40);
    const knob = isoPoint(380, r.y, 28);
    room.fillStyle(0xffcb40, 1).fillCircle(knob.x, knob.y, 3);
    fill(0xff957a, isoWallPoints({ x: r.x, y: 250 }, { x: r.x, y: 310 }, 60, 24), 0x12333a);

    const signs: Phaser.GameObjects.GameObject[] = [this.smallLabel(isoPoint(350, r.y, 76), 'CORRIDOR')];

    for (const tile of STAGE1_CREAKY_TILES) {
      // Loose planks with gaps and a crack, so they don't depend on colour
      fill(0x8a5230, isoRectPoints(tile.x, tile.y, tile.w, tile.h), 0xffcb40);
      room.lineStyle(2, 0x4a2a18, 1);
      for (const part of [0.33, 0.67]) {
        const y = tile.y + tile.h * part;
        room.lineBetween(isoX(tile.x, y), isoY(tile.x, y), isoX(tile.x + tile.w, y), isoY(tile.x + tile.w, y));
      }
      signs.push(this.smallLabel(isoPoint(tile.x + tile.w / 2, tile.y + tile.h / 2), 'CREAK!', '#ffcb40'));
    }
    return [room, ...signs];
  }

  private smallLabel({ x, y }: IsoPoint, words: string, colour = '#fff5dc'): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, words, { fontFamily: FONTS.body, fontSize: '12px', color: colour, stroke: '#0b1f24', strokeThickness: 4 })
      .setOrigin(0.5);
  }

  /** Paints a box, and returns its picture so more can be painted on it. */
  private paintBox(art: Phaser.GameObjects.Graphics, box: Rect, high: number, colour: number, low = 0): void {
    const faces = isoBoxFaces(box.x, box.y, box.w, box.h, high, low);
    for (const [points, shade] of [[faces.left, 0.72], [faces.right, 0.56], [faces.top, 1]] as const) {
      art.fillStyle(shadeColor(colour, shade), 1).fillPoints(points, true);
      art.lineStyle(1.5, 0x0b1f24, 0.7).strokePoints(points, true);
    }
  }

  private paintFurniture(piece: Rect): Phaser.GameObjects.Container {
    const art = this.add.graphics();
    art.fillStyle(0x0b1f24, 0.28).fillPoints(isoRectPoints(piece.x - 4, piece.y + 6, piece.w + 12, piece.h + 8), true);
    let top = 30;
    const bed = (high: number, blanket: number): void => {
      this.paintBox(art, piece, high - 10, 0x8a5230, high - 20);
      this.paintBox(art, piece, high, 0xfff5dc, high - 10);
      this.paintBox(art, { ...piece, x: piece.x + piece.w * 0.34, w: piece.w * 0.66 }, high + 2, blanket, high - 10);
      this.paintBox(art, { x: piece.x + 6, y: piece.y + 10, w: 24, h: piece.h - 20 }, high + 6, 0xa9c8c6, high);
    };
    if (piece.label === 'BUNK BED') {
      for (const [x, y] of [[0, 0], [piece.w - 7, 0], [0, piece.h - 7], [piece.w - 7, piece.h - 7]] as const) {
        this.paintBox(art, { x: piece.x + x, y: piece.y + y, w: 7, h: 7 }, 58, 0x6b3d22);
      }
      bed(24, 0xff957a);
      bed(60, 0x7aeacd);
      top = 68;
    } else if (piece.label === 'ROOMIE BED') {
      bed(24, 0x3b8ea5);
      // The roommate, asleep
      const head = isoPoint(piece.x + 20, piece.y + piece.h / 2, 36);
      art.fillStyle(0xd99a6c, 1).fillCircle(head.x, head.y, 8).fillStyle(0x2b1a14, 1).fillEllipse(head.x - 3, head.y - 5, 15, 9);
      this.paintBox(art, { x: piece.x + 42, y: piece.y + 16, w: piece.w - 52, h: piece.h - 30 }, 34, 0x3b8ea5, 26);
      top = 40;
    } else if (piece.label === 'ALMIRAH') {
      this.paintBox(art, piece, 92, 0x9fb3b8);
      art.lineStyle(2, 0x0b1f24, 0.7);
      const [a, b] = [isoPoint(piece.x + piece.w, piece.y + piece.h / 2, 90), isoPoint(piece.x + piece.w, piece.y + piece.h / 2, 3)];
      art.lineBetween(a.x, a.y, b.x, b.y);
      top = 92;
    } else if (piece.label === 'STUDY DESK') {
      this.paintBox(art, piece, 34, 0xa8683a);
      for (const [x, y, colour] of [[14, 12, 0xff957a], [50, 20, 0x7aeacd], [88, 14, 0xfff5dc]] as const) {
        this.paintBox(art, { x: piece.x + x, y: piece.y + y, w: 26, h: 20 }, 40, colour, 34);
      }
      top = 42;
    } else {
      this.paintBox(art, piece, 30, 0x3f6f4f);
      for (const x of [0.25, 0.75]) this.paintBox(art, { x: piece.x + piece.w * x - 4, y: piece.y, w: 8, h: piece.h }, 32, 0xffcb40);
      top = 32;
    }
    // The bed's name goes on its near side, so it doesn't cover the plug.
    const isBed = piece.label === 'ROOMIE BED';
    const spot = isBed ? isoPoint(piece.x + piece.w / 2, piece.y + piece.h, 2) : isoPoint(piece.x + piece.w / 2, piece.y + piece.h / 2, top + 14);
    const sign = this.smallLabel(spot, piece.label ?? '');
    return this.add.container(0, 0, [art, sign]).setDepth(depthOfFurniture(piece));
  }

  /** The wall and floor behind the desk in Stages 2 and 3. */
  private paintCorner(top: number, bottom: number): Phaser.GameObjects.Graphics {
    const [left, width] = [32, CANVAS_WIDTH - 64];
    const floor = top + (bottom - top) * 0.52;
    const art = this.add.graphics();
    art.fillStyle(0x2c6470, 1).fillRect(left, top, width, floor - top);
    art.fillStyle(0x245561, 1);
    for (let x = left; x < left + width; x += 64) art.fillRect(x, top, 32, floor - top);
    art.fillStyle(0x29525c, 1).fillRect(left, floor, width, bottom - floor);
    art.lineStyle(2, 0x356672, 1);
    for (let x = -2; x <= 2; x++) art.lineBetween(480 + x * 130, floor, 480 + x * 190, bottom);
    art.lineBetween(left, floor + (bottom - floor) * 0.45, left + width, floor + (bottom - floor) * 0.45);
    art.fillStyle(0x183f48, 1).fillRect(left, floor - 8, width, 8);
    return art.lineStyle(3, 0x12333a, 1).strokeRect(left, top, width, bottom - top);
  }

  private paintDesk(x: number, y: number, w: number, h: number, high: number): Phaser.GameObjects.Graphics {
    const art = this.add.graphics().setX(CANVAS_WIDTH / 2 - ISO_ORIGIN_X); // these stages are centred on the screen
    art.fillStyle(0x0b1f24, 0.3).fillPoints(isoRectPoints(x - 8, y + 10, w + 24, h + 14), true);
    this.paintBox(art, { x, y, w, h }, high, 0xa8683a);
    return art;
  }

  private buildStage1(): void {
    this.stageLayer.add(this.paintRoom());

    this.s1CreakHighlight = this.add.graphics();
    this.stageLayer.add(this.s1CreakHighlight);

    // ---- Power socket (iso ring on floor under desk) ----
    this.s1PlugContainer = this.add.container(isoX(PLUG_POINT.x, PLUG_POINT.y), isoY(PLUG_POINT.x, PLUG_POINT.y));
    this.s1PlugRing = this.add
      .ellipse(0, 0, PLUG_POINT.radius * 1.7, PLUG_POINT.radius * 0.85, 0x10b981, 0.16)
      .setStrokeStyle(3, 0x6f9499, 0.8);
    const plugBox = this.add
      .rectangle(0, -10, 26, 18, 0xfff5dc, 1)
      .setStrokeStyle(2, 0x0b1f24);
    const plugDots = this.add
      .text(0, -11, ': :', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#0b1f24',
      })
      .setOrigin(0.5);
    const plugLabel = this.add
      .text(0, -30, 'PLUG SOCKET', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#a9c8c6',
      })
      .setOrigin(0.5);
    this.s1PlugContainer.add([this.s1PlugRing, plugBox, plugDots, plugLabel]);
    this.stageLayer.add(this.s1PlugContainer.setDepth(depthInRoom(PLUG_POINT.x, PLUG_POINT.y)));

    // ---- 3 collectible items (iso positions, depth-sorted) ----
    for (const item of this.gameState.items) {
      const c = this.add.container(isoX(item.x, item.y), isoY(item.x, item.y));
      c.setDepth(depthInRoom(item.x, item.y));
      const ring = this.add
        .ellipse(0, 0, 52, 26, 0xffcb40, 0.18)
        .setStrokeStyle(2, 0xffcb40, 0.9);
      const texKey = `hostel-${item.id}`;
      const sprite = this.add.image(0, -14, texKey).setScale(1);
      const lbl = this.add
        .text(0, 16, item.label.toUpperCase(), {
          fontFamily: FONTS.body,
          fontSize: '12px',
            color: '#ffe08a',
          backgroundColor: '#0b1f24',
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5);
      c.add([ring, sprite, lbl]);
      this.stageLayer.add(c);
      this.s1ItemContainers.set(item.id, c);
    }

    // ---- Player glow + sprite (iso position, depth-sorted) ----
    this.s1Glow = this.add.ellipse(
      isoX(this.gameState.playerX, this.gameState.playerY),
      isoY(this.gameState.playerX, this.gameState.playerY),
      170,
      85,
      0xfff5dc,
      0.08,
    );
    this.stageLayer.add(this.s1Glow);

    this.playerSprite = this.add
      .sprite(0, 0, avatarPicture(this, this.avatar))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.stageLayer.add(this.playerSprite);

    // Furniture goes in last, and the layer is sorted by depth while the player walks.
    for (const piece of STAGE1_OBSTACLES) this.stageLayer.add(this.paintFurniture(piece));
    this.setPlayer(this.playerSprite);

    // ---- HUD strips ----
    this.s1ChecklistText = this.add
      .text(CANVAS_WIDTH - 24, CANVAS_HEIGHT - 22, '[ ] Kettle   [ ] Maggi   [ ] Water', {
        fontFamily: FONTS.body,
        fontSize: '14px',
        color: '#fff5dc',
        backgroundColor: '#0b1f24',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(1, 0.5)
      .setDepth(820);
    this.stageLayer.add(this.s1ChecklistText);

    this.s1CreakHintText = this.add
      .text(330, CANVAS_HEIGHT - 22, 'Arrows, WASD or thumbstick to tiptoe', {
        fontFamily: FONTS.body,
        fontSize: '13px',
        color: '#a9c8c6',
      })
      .setOrigin(0.5)
      .setDepth(820);
    this.stageLayer.add(this.s1CreakHintText);
  }

  private renderStage1(_dt: number): void {
    const s = this.gameState;
    const feet = isoPoint(s.playerX, s.playerY);
    if (this.playerSprite) {
      const step = walkingStep(this.sceneClockMs, s.isMoving);
      const isGoingAway = s.isMoving && this.movement().y < 0;
      const picture = isGoingAway ? avatarBack(this, this.avatar, { step, size: 1 }) : avatarPicture(this, this.avatar, { step });
      this.playerSprite.setTexture(picture).setPosition(feet.x, feet.y).setDepth(depthInRoom(s.playerX, s.playerY) + 0.1);
    }
    this.stageLayer.sort('depth');

    // Update items visibility & pulse
    const pulse = 1 + Math.sin(this.sceneClockMs / 220) * 0.08;
    for (const item of s.items) {
      const container = this.s1ItemContainers.get(item.id);
      if (container) {
        container.setVisible(!item.collected);
        container.setScale(pulse);
      }
    }

    this.s1Glow.setPosition(feet.x, feet.y);

    // Update plug indicator
    const plugLabel = this.s1PlugContainer.list[3] as Phaser.GameObjects.Text;
    if (s.plugReady) {
      this.s1PlugRing.setFillStyle(0x10b981, 0.34).setStrokeStyle(4, 0x7aeacd, 1);
      this.s1PlugContainer.setScale(1 + Math.sin(this.sceneClockMs / 170) * 0.1);
      plugLabel.setText('PLUG IN NOW!').setColor('#7aeacd');
    } else {
      this.s1PlugRing.setFillStyle(0x1d4a53, 0.2).setStrokeStyle(2, 0x6f9499, 0.7);
      this.s1PlugContainer.setScale(1);
      plugLabel.setText('PLUG (NEED 3)').setColor('#a9c8c6');
    }

    // Highlight if player is currently standing on a creaky tile
    this.s1CreakHighlight.clear();
    if (s.onCreakyTile && s.isMoving) {
      this.s1CreakHighlight.lineStyle(4, 0xef4444, 0.9);
      this.s1CreakHighlight.strokeEllipse(
        isoX(s.playerX, s.playerY),
        isoY(s.playerX, s.playerY),
        2 * (26 + Math.sin(this.sceneClockMs / 60) * 6),
        2 * (13 + Math.sin(this.sceneClockMs / 60) * 3),
      );
    }

    // Update checklist text
    const parts = s.items.map((item) => `${item.collected ? '[✓]' : '[ ]'} ${item.label}`);
    const suffix = s.plugReady ? '  → GO TO PLUG!' : '';
    this.s1ChecklistText.setText(`${parts.join('   ')}${suffix}`);
  }

  private buildStage2(): void {
    // 1. TOP CORRIDOR RADAR PANEL (Visual footsteps indicator for muted players!)
    const radarBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 136, 880, 108, 0x12333a, 1)
      .setStrokeStyle(3, 0x1d4a53);
    this.stageLayer.add(radarBg);

    const corridorLabel = this.add.text(56, 90, 'HOSTEL CORRIDOR RADAR (VISUAL FOOTSTEPS)', {
      fontFamily: FONTS.body,
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#a9c8c6',
    });
    this.stageLayer.add(corridorLabel);

    // Corridor track line
    const track = this.add
      .rectangle(390, 140, 620, 32, 0x12333a, 1)
      .setStrokeStyle(2, 0x2c6470);
    const doorMarker = this.add
      .rectangle(684, 140, 44, 42, 0x7c2d12, 1)
      .setStrokeStyle(2, 0xffcb40);
    const doorMarkerTxt = this.add
      .text(684, 140, 'YOUR\nDOOR', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#fff5dc',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([track, doorMarker, doorMarkerTxt]);

    // Footstep visual markers along track
    this.s2StepIcons = [];
    for (let i = 0; i < 6; i++) {
      const stepTxt = this.add
        .text(130 + i * 94, 140, 'STEP', {
          fontFamily: FONTS.body,
          fontSize: '12px',
            color: '#6f9499',
        })
        .setOrigin(0.5);
      this.s2StepIcons.push(stepTxt);
      this.stageLayer.add(stepTxt);
    }

    // Moving Warden silhouette on corridor radar
    this.s2WardenIcon = this.add.container(110, 140);
    const wCone = this.add.triangle(32, 0, 0, 0, 46, -14, 46, 14, 0xfde047, 0.35);
    const wBody = this.add.circle(0, 0, 14, 0xef4444, 1).setStrokeStyle(2, 0xfff5dc);
    const wTxt = this.add
      .text(0, 0, 'W', {
        fontFamily: FONTS.body,
        fontSize: '13px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.s2WardenIcon.add([wCone, wBody, wTxt]);
    this.stageLayer.add(this.s2WardenIcon);

    // Proximity meter bar under corridor
    this.add.rectangle(390, 174, 620, 10, 0x0b1f24, 1).setStrokeStyle(1, 0x1d4a53);
    this.s2ProximityFill = this.add
      .rectangle(80, 174, 20, 8, 0x10b981, 1)
      .setOrigin(0, 0.5);
    this.stageLayer.add(this.s2ProximityFill);

    // Right status sign (shape + text + color)
    this.s2PatrolBadgeBg = this.add
      .rectangle(812, 138, 176, 72, 0x064e3b, 1)
      .setStrokeStyle(3, 0x7aeacd);
    this.s2PatrolBadgeText = this.add
      .text(812, 138, '[OK] SAFE\nHOLD TO BOIL', {
        fontFamily: FONTS.body,
        fontSize: '15px',
        color: '#d1fae5',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([this.s2PatrolBadgeBg, this.s2PatrolBadgeText]);

    // 2. CENTER DESK & KETTLE SCENE (isometric diorama)
    this.stageLayer.add(this.paintCorner(216, 446));
    this.stageLayer.add(this.paintDesk(290, 375, 300, 130, 40));

    // The player listens at the left of the desk
    this.playerSprite = this.add.sprite(205, 402, avatarPicture(this, this.avatar, { size: 2 })).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    const playerLbl = this.add
      .text(205, 424, 'YOU, LISTENING', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#fff5dc',
      })
      .setOrigin(0.5);
    this.stageLayer.add([this.playerSprite, playerLbl]);
    this.setPlayer(this.playerSprite);

    // Maggi + Water props beside kettle (on desk top)
    const maggiProp = this.add.image(392, 320, 'hostel-maggi').setScale(1.35);
    const waterProp = this.add.image(566, 318, 'hostel-water').setScale(1.35);
    this.stageLayer.add([maggiProp, waterProp]);

    // Kettle centerpiece (on desk top)
    this.s2KettleGroup = this.add.container(480, 290);
    this.s2CoilGlow = this.add.circle(0, 34, 46, 0xf97316, 0.08);
    const kettleBase = this.add.rectangle(0, 42, 118, 18, 0x12333a, 1).setStrokeStyle(2, 0x2c6470);
    const kettleImg = this.add.image(0, -2, 'hostel-kettle').setScale(2.6);
    this.s2KettleGroup.add([this.s2CoilGlow, kettleBase, kettleImg]);
    this.stageLayer.add(this.s2KettleGroup);

    // Whistle alert text
    this.s2WhistleText = this.add
      .text(480, 246, '!! WHISTLE ALERT — RELEASE NOW !!', {
        fontFamily: FONTS.body,
        fontSize: '18px',
        color: '#fff5dc',
        backgroundColor: '#b91c1c',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.stageLayer.add(this.s2WhistleText);

    // Boil Progress Bar (right side of desk panel)
    const boilTitle = this.add
      .text(775, 250, 'BOIL PROGRESS', {
        fontFamily: FONTS.body,
        fontSize: '13px',
        color: '#ffcb40',
      })
      .setOrigin(0.5);
    const boilBg = this.add
      .rectangle(775, 294, 210, 34, 0x0b1f24, 1)
      .setStrokeStyle(3, 0x2c6470);
    this.s2BoilFill = this.add
      .rectangle(672, 294, 0, 28, 0xf59e0b, 1)
      .setOrigin(0, 0.5);
    this.s2BoilText = this.add
      .text(775, 294, '0%', {
        fontFamily: FONTS.body,
        fontSize: '18px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const boilNote = this.add
      .text(775, 336, 'Reach 100% before\ntime runs out!', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#a9c8c6',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([boilTitle, boilBg, this.s2BoilFill, this.s2BoilText, boilNote]);

    // 3. HUGE BOTTOM HOLD BUTTON (>= 64px tall for touch & mouse!)
    this.s2ActionBtnBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 488, 420, 64, 0xd97706, 1)
      .setStrokeStyle(3, 0xfff5dc)
      .setInteractive({ useHandCursor: true });
    this.s2ActionBtnText = this.add
      .text(CANVAS_WIDTH / 2, 488, 'HOLD [SPACE] OR HOLD HERE TO BOIL', {
        fontFamily: FONTS.body,
        fontSize: '18px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.s2ActionBtnBg.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.holdingPointer = pointer.id;
    });

    this.stageLayer.add([this.s2ActionBtnBg, this.s2ActionBtnText]);
  }

  private renderStage2(dt: number): void {
    const s = this.gameState;

    // Move Warden along corridor radar
    const wardenX = 110 + s.wardenProximity * 542;
    this.s2WardenIcon.setPosition(wardenX, 140 + Math.sin(this.sceneClockMs / 100) * 3);
    this.s2ProximityFill.setSize(Math.max(8, s.wardenProximity * 620), 8);

    // Animate visual footsteps markers
    const activeStepIdx = Math.floor((this.sceneClockMs / 240) % this.s2StepIcons.length);
    this.s2StepIcons.forEach((step, idx) => {
      if (s.wardenPatrolPhase === 'near') {
        step.setColor(idx >= 3 ? '#ff957a' : '#6f9499');
        step.setText(idx === activeStepIdx ? 'THUMP!' : 'STEP');
      } else if (s.wardenPatrolPhase === 'approaching') {
        step.setColor(idx === activeStepIdx ? '#ffcb40' : '#2c6470');
        step.setText(idx === activeStepIdx ? 'STEP!' : 'step');
      } else {
        step.setColor('#1d4a53');
        step.setText('·');
      }
    });

    // Corridor status badge (shape + text + color)
    if (s.wardenPatrolPhase === 'near') {
      this.s2PatrolBadgeBg.setFillStyle(0x7f1d1d, 1).setStrokeStyle(3, 0xff957a);
      this.s2PatrolBadgeText.setText('[STOP] AT DOOR!\nRELEASE NOW!').setColor('#fee2e2');
      this.s2ProximityFill.setFillStyle(0xef4444, 1);
      this.sfx.playFootstep(this.sceneClockMs, true);
    } else if (s.wardenPatrolPhase === 'approaching') {
      this.s2PatrolBadgeBg.setFillStyle(0x78350f, 1).setStrokeStyle(3, 0xffcb40);
      this.s2PatrolBadgeText.setText('[!] FOOTSTEPS\nGET READY...').setColor('#fff5dc');
      this.s2ProximityFill.setFillStyle(0xf59e0b, 1);
      this.sfx.playFootstep(this.sceneClockMs, false);
    } else {
      this.s2PatrolBadgeBg.setFillStyle(0x064e3b, 1).setStrokeStyle(3, 0x7aeacd);
      this.s2PatrolBadgeText.setText('[OK] FAR AWAY\nSAFE TO BOIL').setColor('#d1fae5');
      this.s2ProximityFill.setFillStyle(0x10b981, 1);
    }

    // Boil progress bar
    const pct = Math.round(s.boilProgress);
    this.s2BoilFill.setSize((s.boilProgress / 100) * 206, 28);
    this.s2BoilText.setText(`${pct}%`);

    // Kettle feedback & steam puffs
    this.sfx.setBoilingLoop(s.isHeating && s.status === 'playing');
    if (s.isHeating) {
      const shake = s.wardenPatrolPhase === 'near' ? 6 : 2;
      this.s2KettleGroup.setPosition(
        480 + Math.sin(this.sceneClockMs / 25) * shake,
        290 + Math.cos(this.sceneClockMs / 30) * (shake * 0.5),
      );
      this.s2CoilGlow.setFillStyle(0xf97316, 0.45);
      this.s2ActionBtnBg.setFillStyle(0xea580c, 1);
      this.s2ActionBtnText.setText('BOILING... (RELEASE TO STOP)');

      this.s2SteamTimer += dt;
      if (this.s2SteamTimer >= 0.16) {
        this.s2SteamTimer = 0;
        const puff = this.add
          .circle(480 + Phaser.Math.Between(-24, 24), 238, Phaser.Math.Between(6, 12), 0xfff5dc, 0.55)
          .setDepth(400);
        this.fxLayer.add(puff);
        this.tweens.add({
          targets: puff,
          y: 186,
          alpha: 0,
          scale: 1.9,
          duration: 600,
          onComplete: () => puff.destroy(),
        });
      }
    } else {
      this.s2KettleGroup.setPosition(480, 290);
      this.s2CoilGlow.setFillStyle(0xf97316, 0.06);
      this.s2ActionBtnBg.setFillStyle(0xb45309, 1);
      this.s2ActionBtnText.setText('HOLD [SPACE] OR HOLD HERE TO BOIL');
    }

    const whistling = s.isHeating && s.wardenPatrolPhase === 'near';
    this.s2WhistleText.setVisible(whistling);
    if (whistling) {
      this.sfx.playWhistle(this.sceneClockMs);
    }
  }

  private buildStage3(): void {
    this.stageLayer.add(this.paintCorner(84, 446));

    // 1. TOP-CENTER HOSTEL DOOR & WARDEN WARNING PANEL
    this.s3DoorPanel = this.add
      .rectangle(CANVAS_WIDTH / 2, 134, 152, 86, 0x451a03, 1)
      .setStrokeStyle(3, 0x92400e);
    const doorKnob = this.add.circle(CANVAS_WIDTH / 2 + 52, 136, 5, 0xffcb40);
    const doorLbl = this.add
      .text(CANVAS_WIDTH / 2, 108, 'HOSTEL DOOR', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#ffe08a',
      })
      .setOrigin(0.5);

    // Flashlight sweep cone (visible only when warden opens door)
    this.s3DoorCone = this.add
      .triangle(CANVAS_WIDTH / 2, 240, 0, -90, -140, 120, 140, 120, 0xfde047, 0.25)
      .setVisible(false);

    this.s3DoorStatusBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 142, 260, 40, 0x064e3b, 0.95)
      .setStrokeStyle(2, 0x7aeacd);
    this.s3DoorStatusText = this.add
      .text(CANVAS_WIDTH / 2, 138, '[OK] DOOR CLOSED', {
        fontFamily: FONTS.body,
        fontSize: '14px',
        color: '#d1fae5',
      })
      .setOrigin(0.5);

    const doorBarBg = this.add.rectangle(CANVAS_WIDTH / 2, 156, 236, 6, 0x0b1f24, 1);
    this.s3DoorCountdownFill = this.add
      .rectangle(CANVAS_WIDTH / 2 - 118, 156, 0, 6, 0xffcb40, 1)
      .setOrigin(0, 0.5);

    this.stageLayer.add([
      this.s3DoorPanel,
      doorKnob,
      doorLbl,
      this.s3DoorCone,
      this.s3DoorStatusBg,
      this.s3DoorStatusText,
      doorBarBg,
      this.s3DoorCountdownFill,
    ]);

    // 2. CENTER STUDENT + MAGGI BOWL / HIDDEN KETTLE (isometric desk)
    this.stageLayer.add(this.paintDesk(320, 365, 220, 130, 36));

    this.playerSprite = this.add.sprite(336, 392, avatarPicture(this, this.avatar, { size: 2 })).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.stageLayer.add(this.playerSprite);
    this.setPlayer(this.playerSprite);

    // Visible Kettle + Steaming Maggi bowl
    this.s3KettleNormal = this.add.container(CANVAS_WIDTH / 2 - 14, 304);
    const kImg = this.add.image(-16, -6, 'hostel-kettle').setScale(1.7);
    const bowl = this.add
      .arc(46, 8, 22, 0, 180, false, 0xffcb40, 1)
      .setStrokeStyle(3, 0x92400e);
    const bowlLbl = this.add
      .text(14, 34, 'HOT MAGGI + KETTLE', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#ffe08a',
      })
      .setOrigin(0.5);
    this.s3KettleNormal.add([kImg, bowl, bowlLbl]);
    this.stageLayer.add(this.s3KettleNormal);

    // Hidden under hostel blanket
    this.s3KettleBlanket = this.add.container(CANVAS_WIDTH / 2 - 14, 304).setVisible(false);
    const blanket = this.add
      .rectangle(14, 2, 184, 62, 0x1d4ed8, 1)
      .setStrokeStyle(3, 0x93c5fd);
    const blanketTxt = this.add
      .text(14, 2, 'HIDDEN UNDER BLANKET\n"Just sleeping sir! Zzz"', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: '#eff6ff',
        align: 'center',
      })
      .setOrigin(0.5);
    this.s3KettleBlanket.add([blanket, blanketTxt]);
    this.stageLayer.add(this.s3KettleBlanket);

    this.s3MatesFedText = this.add
      .text(CANVAS_WIDTH / 2, 430, 'Mates Fed: 0  ·  Tap mates (or keys 1-4) to share a bite', {
        fontFamily: FONTS.body,
        fontSize: '13px',
        color: '#fff5dc',
      })
      .setOrigin(0.5);
    this.stageLayer.add(this.s3MatesFedText);

    // 3. FOUR HOSTEL MATE SLOTS (Large touch targets >= 100px tall!)
    const slotCoords: Array<{ slotIndex: 0 | 1 | 2 | 3; x: number; y: number; title: string }> = [
      { slotIndex: 0, x: 162, y: 156, title: '[1] LEFT WINDOW' },
      { slotIndex: 1, x: 162, y: 290, title: '[2] TOP BUNK' },
      { slotIndex: 2, x: 798, y: 156, title: '[3] RIGHT WINDOW' },
      { slotIndex: 3, x: 798, y: 290, title: '[4] BALCONY' },
    ];

    this.s3MateSlots = slotCoords.map((cfg) => {
      const container = this.add.container(cfg.x, cfg.y).setVisible(false);
      const bgCard = this.add
        .rectangle(0, 0, 212, 114, 0x12333a, 1)
        .setStrokeStyle(3, 0xf59e0b);
      const nameText = this.add
        .text(-94, -44, cfg.title, {
          fontFamily: FONTS.body,
          fontSize: '12px',
            color: '#ffcb40',
        })
        .setOrigin(0, 0.5);
      const urgentBadge = this.add
        .text(94, -44, 'TAP!', {
          fontFamily: FONTS.body,
          fontSize: '12px',
            color: '#ffffff',
          backgroundColor: '#10b981',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0.5);
      const lineText = this.add
        .text(0, -4, '"Bro is that Maggi??"', {
          fontFamily: FONTS.body,
          fontSize: '15px',
            color: '#fff5dc',
          align: 'center',
          wordWrap: { width: 192 },
        })
        .setOrigin(0.5);
      const barBg = this.add
        .rectangle(0, 36, 184, 14, 0x0b1f24, 1)
        .setStrokeStyle(1, 0x2c6470);
      const barFill = this.add
        .rectangle(-91, 36, 182, 10, 0x22c55e, 1)
        .setOrigin(0, 0.5);

      const hitZone = this.add
        .zone(0, 0, 212, 114)
        .setInteractive({ useHandCursor: true });

      hitZone.on('pointerdown', () => {
        if (this.gameState.stage === 3 && this.gameState.status === 'playing') {
          this.queuedFeedSlot = cfg.slotIndex;
        }
      });

      container.add([bgCard, nameText, urgentBadge, lineText, barBg, barFill, hitZone]);
      this.stageLayer.add(container);

      return {
        slotIndex: cfg.slotIndex,
        x: cfg.x,
        y: cfg.y,
        container,
        bg: bgCard,
        nameText,
        lineText,
        barBg,
        barFill,
        urgentBadge,
        hitZone,
      };
    });

    // 4. BIG HIDE BUTTON AT BOTTOM (>= 64px tall!)
    this.s3ActionBtnBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 488, 440, 64, 0x2563eb, 1)
      .setStrokeStyle(3, 0xbfdbfe)
      .setInteractive({ useHandCursor: true });
    this.s3ActionBtnText = this.add
      .text(CANVAS_WIDTH / 2, 488, 'HOLD [SPACE] OR HOLD HERE TO HIDE KETTLE', {
        fontFamily: FONTS.body,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.s3ActionBtnBg.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.holdingPointer = pointer.id;
    });

    this.stageLayer.add([this.s3ActionBtnBg, this.s3ActionBtnText]);
  }

  private renderStage3(_dt: number): void {
    const s = this.gameState;

    // Update Door & Warden visuals
    if (s.wardenDoorPhase === 'warning') {
      const flash = Math.floor(this.sceneClockMs / 150) % 2 === 0;
      this.s3DoorPanel.setFillStyle(flash ? 0x92400e : 0x451a03, 1).setStrokeStyle(4, 0xffcb40);
      this.s3DoorCone.setVisible(false);
      this.s3DoorStatusBg.setFillStyle(0x78350f, 1).setStrokeStyle(3, 0xffcb40);
      this.s3DoorStatusText
        .setText(`[!] KNOCK! OPENING IN ${s.wardenDoorPhaseRemaining.toFixed(1)}s`)
        .setColor('#fff5dc');
      const frac = Math.min(1, s.wardenDoorPhaseRemaining / 1.8);
      this.s3DoorCountdownFill.setSize(frac * 236, 6).setFillStyle(0xffcb40, 1);
    } else if (s.wardenDoorPhase === 'open') {
      this.s3DoorPanel.setFillStyle(0xffe08a, 1).setStrokeStyle(4, 0xef4444);
      this.s3DoorCone.setVisible(true);
      this.s3DoorCone.setAngle(Math.sin(this.sceneClockMs / 180) * 14);
      this.s3DoorStatusBg.setFillStyle(0x7f1d1d, 1).setStrokeStyle(3, 0xff957a);
      this.s3DoorStatusText
        .setText(s.isHiding ? '[OK] HIDDEN — HOLD STILL!' : '[X] DOOR OPEN — HIDE NOW!')
        .setColor('#fee2e2');
      const frac = Math.min(1, s.wardenDoorPhaseRemaining / 2.4);
      this.s3DoorCountdownFill.setSize(frac * 236, 6).setFillStyle(0xef4444, 1);
    } else {
      this.s3DoorPanel.setFillStyle(0x451a03, 1).setStrokeStyle(3, 0x92400e);
      this.s3DoorCone.setVisible(false);
      this.s3DoorStatusBg.setFillStyle(0x064e3b, 1).setStrokeStyle(2, 0x7aeacd);
      this.s3DoorStatusText.setText('[OK] DOOR CLOSED — SHARE MAGGI').setColor('#d1fae5');
      this.s3DoorCountdownFill.setSize(0, 6);
    }

    // Update Kettle / Blanket state
    this.s3KettleNormal.setVisible(!s.isHiding);
    this.s3KettleBlanket.setVisible(s.isHiding);
    if (s.isHiding) {
      this.s3ActionBtnBg.setFillStyle(0x1d4ed8, 1);
      this.s3ActionBtnText.setText('HIDING KETTLE... (RELEASE TO FEED MATES)');
    } else {
      this.s3ActionBtnBg.setFillStyle(0x2563eb, 1);
      this.s3ActionBtnText.setText('HOLD [SPACE] OR HOLD HERE TO HIDE KETTLE');
    }

    this.s3MatesFedText.setText(
      `Mates Fed: ${s.matesFed}  ·  Tap mates (or keys 1-4) to give a bite`,
    );

    // Update 4 hostel mate cards
    const activeBySlot = new Map(s.mates.map((m) => [m.slotIndex, m]));
    for (const ui of this.s3MateSlots) {
      const mate = activeBySlot.get(ui.slotIndex);
      if (!mate) {
        ui.container.setVisible(false);
        continue;
      }

      ui.container.setVisible(true);
      ui.lineText.setText(`"${mate.line}"`);

      const ratio = Math.max(0, Math.min(1, mate.patience / mate.maxPatience));
      ui.barFill.setSize(ratio * 182, 10);

      if (s.wardenDoorPhase === 'open') {
        ui.bg.setStrokeStyle(3, 0x6f9499);
        ui.barFill.setFillStyle(0x6f9499, 1);
        ui.urgentBadge.setText('DUCKING').setBackgroundColor('#2c6470');
      } else if (ratio < 0.35) {
        ui.bg.setStrokeStyle(4, 0xef4444);
        ui.barFill.setFillStyle(0xef4444, 1);
        ui.urgentBadge.setText('! SHOUTING').setBackgroundColor('#dc2626');
      } else if (ratio < 0.65) {
        ui.bg.setStrokeStyle(3, 0xf59e0b);
        ui.barFill.setFillStyle(0xf59e0b, 1);
        ui.urgentBadge.setText('TAP!').setBackgroundColor('#d97706');
      } else {
        ui.bg.setStrokeStyle(3, 0x7aeacd);
        ui.barFill.setFillStyle(0x22c55e, 1);
        ui.urgentBadge.setText('TAP!').setBackgroundColor('#059669');
      }
    }
  }

  private renderHud(): void {
    const s = this.gameState;

    const stageLabel = this.isDemo
      ? `DEMO · STAGE ${s.stage} / 3`
      : `STAGE ${s.stage} / 3`;
    this.hudStageText.setText(stageLabel);

    if (s.stage === 1) {
      this.hudObjectiveText.setText(
        s.plugReady
          ? 'All items collected! Walk to the PLUG SOCKET under the desk.'
          : 'Tiptoe to collect Kettle, Maggi & Water — avoid CREAKY tiles!',
      );
    } else if (s.stage === 2) {
      this.hudObjectiveText.setText(
        'Hold SPACE / Button to boil to 100% — release when footsteps get close!',
      );
    } else {
      this.hudObjectiveText.setText(
        'Tap mates (or keys 1-4) before they shout · Hold HIDE when Warden knocks!',
      );
    }

    // Timer
    this.hudTimerText.setText(`${s.stageTimeRemaining.toFixed(1)}s`);
    this.hudTimerText.setColor(s.stageTimeRemaining <= 8 ? '#ff957a' : '#fff5dc');

    // Noise meter
    const noiseInt = Math.round(s.noise);
    const noiseRatio = s.noise / NOISE_MAX;
    const peakRatio = s.peakNoise / NOISE_MAX;

    this.hudNoiseFill.setSize(noiseRatio * 244, 16);
    this.hudNoisePeakMark.setX(694 + peakRatio * 244);

    let levelLabel = 'QUIET';
    let colorHex = 0x10b981;
    let textColor = '#7aeacd';
    if (s.noise >= 75) {
      levelLabel = 'DANGER!';
      colorHex = 0xef4444;
      textColor = '#ff957a';
    } else if (s.noise >= 45) {
      levelLabel = 'LOUD';
      colorHex = 0xf59e0b;
      textColor = '#ffcb40';
    } else if (s.noise >= 20) {
      levelLabel = 'CAREFUL';
      colorHex = 0x38bdf8;
      textColor = '#7dd3fc';
    }

    this.hudNoiseFill.setFillStyle(colorHex, 1);
    this.hudNoiseText
      .setText(`NOISE: ${noiseInt}/100 · ${levelLabel}`)
      .setColor(textColor);
  }

  private processStepEvents(): void {
    for (const ev of this.gameState.events) {
      switch (ev.type) {
        case 'creak':
          this.sfx.playCreak(this.sceneClockMs);
          if (ev.x !== undefined && ev.y !== undefined && this.sceneClockMs % 280 < 40) {
            const spot = isoPoint(ev.x, ev.y, 70);
            this.spawnFloatingText(spot.x, spot.y, 'CREAK! +NOISE', '#ff957a');
          }
          break;
        case 'item_collected':
          this.sfx.playPickup();
          if (ev.x !== undefined && ev.y !== undefined) {
            const spot = isoPoint(ev.x, ev.y, 50);
            this.spawnFloatingText(spot.x, spot.y, `GOT ${(ev.label ?? '').toUpperCase()}!`, '#7aeacd');
          }
          break;
        case 'stage_cleared':
          this.sfx.playStageClear();
          break;
        case 'warden_warning':
          this.sfx.playDoorKnock();
          this.spawnFloatingText(CANVAS_WIDTH / 2, 182, 'KNOCK KNOCK! HOLD HIDE!', '#ffcb40');
          break;
        case 'warden_door_open':
          this.sfx.playDoorOpen();
          break;
        case 'mate_fed': {
          this.sfx.playMateFed();
          const slot = this.s3MateSlots.find((m) => m.slotIndex === ev.slotIndex);
          if (slot) {
            this.spawnFloatingText(slot.x, slot.y - 20, ev.label ?? 'W bro!', '#7aeacd');
          }
          break;
        }
        case 'clatter': {
          this.sfx.playCreak(this.sceneClockMs);
          const slot = this.s3MateSlots.find((m) => m.slotIndex === ev.slotIndex);
          if (slot) this.spawnFloatingText(slot.x, slot.y, 'NOBODY HERE! +NOISE', '#ff957a');
          break;
        }
        case 'mate_shouted': {
          this.sfx.playMateShout();
          const slot = this.s3MateSlots.find((m) => m.slotIndex === ev.slotIndex);
          if (slot) {
            this.spawnFloatingText(slot.x, slot.y - 20, 'MAGGI ALERT! +34 NOISE', '#ff957a');
          }
          break;
        }
        default:
          break;
      }
    }
  }
}
