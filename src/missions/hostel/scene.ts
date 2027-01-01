import Phaser from 'phaser';
import { MissionScene } from '../../core/mission';
import {
  isoX,
  isoY,
  depthOf,
  isoRectPoints,
  isoBoxFaces,
  shadeColor,
} from './iso';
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
  type StageNumber,
} from './logic';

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
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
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

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.setBoilingLoop(false);
    }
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
  private builtStage: StageNumber | null = null;
  private sceneClockMs = 0;

  // Input flags (reset safely on pause/resume)
  private spaceKey?: Phaser.Input.Keyboard.Key;
  private shiftKey?: Phaser.Input.Keyboard.Key;
  private keyH?: Phaser.Input.Keyboard.Key;
  private digitKeys: Phaser.Input.Keyboard.Key[] = [];
  private pointerHoldingAction = false;
  private queuedFeedSlot: number | null = null;

  // Shared HUD objects
  private hudStageText!: Phaser.GameObjects.Text;
  private hudObjectiveText!: Phaser.GameObjects.Text;
  private hudTimerText!: Phaser.GameObjects.Text;
  private hudNoiseFill!: Phaser.GameObjects.Rectangle;
  private hudNoisePeakMark!: Phaser.GameObjects.Rectangle;
  private hudNoiseText!: Phaser.GameObjects.Text;
  private bannerContainer!: Phaser.GameObjects.Container;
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

  public preload(): void {
    if (!this.textures.exists('hostel-card')) {
      this.load.image('hostel-card', 'assets/hostel/card.svg');
    }
  }

  public create(): void {
    this.finishedEmitted = false;
    this.builtStage = null;
    this.sceneClockMs = 0;
    this.pointerHoldingAction = false;
    this.queuedFeedSlot = null;
    this.playerSprite = null;
    this.s1ItemContainers = new Map();
    this.s2StepIcons = [];
    this.s3MateSlots = [];

    this.generateRuntimeTextures();

    this.sfx = new HostelSoundFX();
    this.gameState = createInitialState({ isDemo: this.isDemo });

    this.cameras.main.setBackgroundColor('#0b1120');

    // Layers
    this.stageLayer = this.add.container(0, 0).setDepth(10);
    this.fxLayer = this.add.container(0, 0).setDepth(500);

    // Unified movement helper (Arrow keys / WASD + touch thumbstick)
    this.movement = addMovement(this);

    this.setupKeyboardInput();
    this.buildSharedHud();
    this.buildBanner();

    // Pause / Resume / Shutdown lifecycle handlers for Random Events & clean restarts
    const onPause = (): void => {
      this.pointerHoldingAction = false;
      this.queuedFeedSlot = null;
      this.sfx.pause();
      if (this.input.keyboard) {
        this.input.keyboard.resetKeys();
      }
    };

    const onResume = (): void => {
      this.pointerHoldingAction = false;
      this.queuedFeedSlot = null;
      if (this.input.keyboard) {
        this.input.keyboard.resetKeys();
      }
    };

    const onShutdown = (): void => {
      this.events.off(Phaser.Scenes.Events.PAUSE, onPause);
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.sfx.destroy();
      this.pointerHoldingAction = false;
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
    const moveVec = { x: screenVec.x + screenVec.y, y: screenVec.y - screenVec.x };
    const holdKey =
      Boolean(this.spaceKey?.isDown) ||
      (this.gameState.stage === 3 &&
        (Boolean(this.shiftKey?.isDown) || Boolean(this.keyH?.isDown)));
    const holdAction = this.pointerHoldingAction || holdKey;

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
      const clearMsg =
        this.gameState.stage === 2
          ? 'STAGE 1 CLEAR! Kettle plugged in — boil it quietly!'
          : 'MAGGI READY! Share with mates & HIDE from the Warden!';
      this.showBanner(clearMsg, 1800);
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
    // Player sprite (2 AM hostel student in hoodie)
    if (!this.textures.exists('hostel-player')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x38bdf8, 1);
      g.fillRoundedRect(4, 14, 28, 22, 8);
      g.lineStyle(2, 0x0f172a, 1);
      g.strokeRoundedRect(4, 14, 28, 22, 8);
      g.fillStyle(0xfde68a, 1);
      g.fillCircle(18, 12, 10);
      g.strokeCircle(18, 12, 10);
      // Eyes
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(14, 11, 2);
      g.fillCircle(22, 11, 2);
      g.generateTexture('hostel-player', 36, 38);
      g.destroy();
    }

    // Electric Kettle sprite
    if (!this.textures.exists('hostel-kettle')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xcbd5e1, 1);
      g.fillRoundedRect(8, 10, 26, 26, 5);
      g.lineStyle(2, 0x0f172a, 1);
      g.strokeRoundedRect(8, 10, 26, 26, 5);
      g.fillStyle(0x334155, 1);
      g.fillRect(10, 6, 22, 6);
      // Handle
      g.lineStyle(4, 0x1e293b, 1);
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
      g.fillStyle(0xfacc15, 1);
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
      .rectangle(CANVAS_WIDTH / 2, 34, CANVAS_WIDTH, 68, 0x0f172a, 0.96)
      .setDepth(800);
    const hudLine = this.add
      .rectangle(CANVAS_WIDTH / 2, 68, CANVAS_WIDTH, 2, 0x334155, 1)
      .setDepth(801);
    void hudBg;
    void hudLine;

    this.hudStageText = this.add
      .text(20, 12, 'STAGE 1 / 3', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fbbf24',
      })
      .setDepth(810);

    this.hudObjectiveText = this.add
      .text(20, 36, 'Collect Kettle, Maggi & Water — avoid CREAKY tiles!', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '14px',
        color: '#e2e8f0',
      })
      .setDepth(810);

    // Timer block (center-right)
    this.add
      .text(566, 12, 'TIME LEFT', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setDepth(810);

    this.hudTimerText = this.add
      .text(566, 28, '35.0s', {
        fontFamily: 'monospace',
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setDepth(810);

    // Noise Meter (top-right, accessible text + bar + peak marker)
    this.hudNoiseText = this.add
      .text(692, 12, 'NOISE: 0 / 100 · QUIET', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#34d399',
      })
      .setDepth(810);

    this.add
      .rectangle(816, 44, 248, 20, 0x1e293b, 1)
      .setStrokeStyle(2, 0x475569)
      .setDepth(809);

    this.hudNoiseFill = this.add
      .rectangle(694, 44, 0, 16, 0x10b981, 1)
      .setOrigin(0, 0.5)
      .setDepth(810);

    this.hudNoisePeakMark = this.add
      .rectangle(694, 44, 3, 22, 0xfef08a, 0.9)
      .setOrigin(0.5)
      .setDepth(811);
  }

  private buildBanner(): void {
    this.bannerContainer = this.add
      .container(CANVAS_WIDTH / 2, 106)
      .setDepth(920)
      .setVisible(false);

    const bg = this.add
      .rectangle(0, 0, 620, 44, 0x0f172a, 0.94)
      .setStrokeStyle(2, 0xfbbf24, 1);

    this.bannerText = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fef3c7',
      })
      .setOrigin(0.5);

    this.bannerContainer.add([bg, this.bannerText]);
  }

  private showBanner(message: string, durationMs = 1800): void {
    this.bannerText.setText(message);
    this.bannerContainer.setVisible(true);
    this.bannerContainer.setAlpha(1);

    this.time.delayedCall(durationMs, () => {
      if (this.bannerContainer && this.bannerContainer.active) {
        this.bannerContainer.setVisible(false);
      }
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color = '#fef08a'): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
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
    this.builtStage = stage;
    this.pointerHoldingAction = false;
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
      this.showBanner('2 AM HOSTEL: Grab Kettle, Maggi & Water — then Plug In!', 2400);
    } else if (stage === 2) {
      this.buildStage2();
      const msg = this.isDemo
        ? 'DEMO STAGE 2: Hold SPACE or Button to Boil — Release when Warden passes!'
        : 'STAGE 2: Hold SPACE or Button to Boil — Watch Corridor Footsteps!';
      this.showBanner(msg, 2400);
    } else {
      this.buildStage3();
      this.showBanner('BOSS STAGE: Tap hungry mates (or 1-4) · Hold SPACE/Button to HIDE!', 2400);
    }
  }

  private buildStage1(): void {
    const r = ROOM_BOUNDS;

    // ---- Isometric floor (diamond) ----
    const floorGfx = this.add.graphics();
    floorGfx.fillStyle(0x162033, 1);
    floorGfx.fillPoints(isoRectPoints(r.x, r.y, r.w, r.h), true);
    floorGfx.lineStyle(4, 0x475569, 1);
    floorGfx.strokePoints(isoRectPoints(r.x, r.y, r.w, r.h), true);
    this.stageLayer.add(floorGfx);

    // ---- Back walls (two raised faces along the far edges) ----
    const wallH = 74;
    const wallGfx = this.add.graphics();
    // Wall along top edge (y = r.y): from (r.x,r.y) to (r.x+r.w, r.y)
    const wA = [isoX(r.x, r.y), isoY(r.x, r.y)] as const;
    const wB = [isoX(r.x + r.w, r.y), isoY(r.x + r.w, r.y)] as const;
    wallGfx.fillStyle(0x1f2b42, 1);
    wallGfx.fillPoints(
      [wA[0], wA[1] - wallH, wB[0], wB[1] - wallH, wB[0], wB[1], wA[0], wA[1]],
      true,
    );
    wallGfx.lineStyle(2, 0x475569, 1);
    wallGfx.strokePoints(
      [wA[0], wA[1] - wallH, wB[0], wB[1] - wallH, wB[0], wB[1], wA[0], wA[1]],
      true,
    );
    // Wall along left edge (x = r.x): from (r.x,r.y) to (r.x, r.y+r.h)
    const wC = [isoX(r.x, r.y + r.h), isoY(r.x, r.y + r.h)] as const;
    wallGfx.fillStyle(0x18233a, 1);
    wallGfx.fillPoints(
      [wA[0], wA[1] - wallH, wC[0], wC[1] - wallH, wC[0], wC[1], wA[0], wA[1]],
      true,
    );
    wallGfx.lineStyle(2, 0x475569, 1);
    wallGfx.strokePoints(
      [wA[0], wA[1] - wallH, wC[0], wC[1] - wallH, wC[0], wC[1], wA[0], wA[1]],
      true,
    );
    this.stageLayer.add(wallGfx);

    // ---- Iso floor tile grid ----
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x1e293b, 0.9);
    for (let x = r.x; x <= r.x + r.w; x += 52) {
      grid.lineBetween(isoX(x, r.y), isoY(x, r.y), isoX(x, r.y + r.h), isoY(x, r.y + r.h));
    }
    for (let y = r.y; y <= r.y + r.h; y += 52) {
      grid.lineBetween(isoX(r.x, y), isoY(r.x, y), isoX(r.x + r.w, y), isoY(r.x + r.w, y));
    }
    this.stageLayer.add(grid);

    // ---- Corridor door (on the top wall) ----
    const doorCx = 350;
    const doorGfx = this.add.graphics();
    const dH = 56;
    doorGfx.fillStyle(0x92400e, 1);
    doorGfx.fillPoints(
      [
        isoX(doorCx - 41, r.y), isoY(doorCx - 41, r.y),
        isoX(doorCx + 41, r.y), isoY(doorCx + 41, r.y),
        isoX(doorCx + 41, r.y), isoY(doorCx + 41, r.y) - dH,
        isoX(doorCx - 41, r.y), isoY(doorCx - 41, r.y) - dH,
      ],
      true,
    );
    doorGfx.lineStyle(2, 0xfbbf24, 1);
    doorGfx.strokePoints(
      [
        isoX(doorCx - 41, r.y), isoY(doorCx - 41, r.y),
        isoX(doorCx + 41, r.y), isoY(doorCx + 41, r.y),
        isoX(doorCx + 41, r.y), isoY(doorCx + 41, r.y) - dH,
        isoX(doorCx - 41, r.y), isoY(doorCx - 41, r.y) - dH,
      ],
      true,
    );
    this.stageLayer.add(doorGfx);
    const doorTxt = this.add
      .text(isoX(doorCx, r.y), isoY(doorCx, r.y) - dH - 12, 'CORRIDOR DOOR', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0.5);
    this.stageLayer.add(doorTxt);

    // ---- Creaky floorboards (iso diamonds + crack lines + label) ----
    const creakGfx = this.add.graphics();
    for (const tile of STAGE1_CREAKY_TILES) {
      creakGfx.fillStyle(0x451a03, 0.78);
      creakGfx.fillPoints(isoRectPoints(tile.x, tile.y, tile.w, tile.h), true);
      creakGfx.lineStyle(2, 0xf59e0b, 0.75);
      creakGfx.strokePoints(isoRectPoints(tile.x, tile.y, tile.w, tile.h), true);
      creakGfx.lineStyle(2, 0xfde68a, 0.45);
      creakGfx.lineBetween(
        isoX(tile.x + 12, tile.y + 12), isoY(tile.x + 12, tile.y + 12),
        isoX(tile.x + tile.w - 14, tile.y + tile.h - 12), isoY(tile.x + tile.w - 14, tile.y + tile.h - 12),
      );
      creakGfx.lineBetween(
        isoX(tile.x + 26, tile.y + tile.h - 10), isoY(tile.x + 26, tile.y + tile.h - 10),
        isoX(tile.x + tile.w - 22, tile.y + 10), isoY(tile.x + tile.w - 22, tile.y + 10),
      );
      const lbl = this.add
        .text(isoX(tile.x + tile.w / 2, tile.y + tile.h / 2), isoY(tile.x + tile.w / 2, tile.y + tile.h / 2), 'CREAK!', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#fde68a',
        })
        .setOrigin(0.5);
      this.stageLayer.add(lbl);
    }
    this.stageLayer.add(creakGfx);
    this.stageLayer.sendToBack(creakGfx);
    this.stageLayer.sendToBack(grid);
    this.stageLayer.sendToBack(floorGfx);

    this.s1CreakHighlight = this.add.graphics();
    this.stageLayer.add(this.s1CreakHighlight);

    // ---- Solid furniture as extruded iso boxes (depth-sorted) ----
    const obsDepths = STAGE1_OBSTACLES.map((o) => depthOf(o.x + o.w, o.y + o.h));
    const order = STAGE1_OBSTACLES.map((o, i) => ({ o, i })).sort((a, b) => obsDepths[a.i]! - obsDepths[b.i]!);
    for (const { o } of order) {
      const h = o.label === 'ALMIRAH' ? 66 : o.label === 'BUNK BED' || o.label === 'ROOMIE BED' ? 26 : 34;
      const faces = isoBoxFaces(o.x, o.y, o.w, o.h, h);
      const base = o.label === 'ALMIRAH' ? 0x78716c : o.label === 'STUDY DESK' ? 0x92400e : 0x475569;
      const gfx = this.add.graphics();
      gfx.fillStyle(shadeColor(base, 0.62), 1);
      gfx.fillPoints(faces.left, true);
      gfx.fillStyle(shadeColor(base, 0.8), 1);
      gfx.fillPoints(faces.right, true);
      gfx.fillStyle(shadeColor(base, 1.25), 1);
      gfx.fillPoints(faces.top, true);
      gfx.lineStyle(2, 0x0f172a, 1);
      gfx.strokePoints(faces.top, true);
      gfx.strokePoints(faces.left, true);
      gfx.strokePoints(faces.right, true);
      gfx.lineStyle(2, 0x94a3b8, 0.7);
      gfx.strokePoints(faces.top, true);
      this.stageLayer.add(gfx);
      const label = this.add
        .text(isoX(o.x + o.w / 2, o.y + o.h / 2), isoY(o.x + o.w / 2, o.y + o.h / 2) - h - 8, o.label ?? '', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbd5e1',
        })
        .setOrigin(0.5);
      this.stageLayer.add(label);
    }

    // ---- Power socket (iso ring on floor under desk) ----
    this.s1PlugContainer = this.add.container(isoX(PLUG_POINT.x, PLUG_POINT.y), isoY(PLUG_POINT.x, PLUG_POINT.y));
    this.s1PlugRing = this.add
      .ellipse(0, 0, PLUG_POINT.radius * 1.7, PLUG_POINT.radius * 0.85, 0x10b981, 0.16)
      .setStrokeStyle(3, 0x64748b, 0.8);
    const plugBox = this.add
      .rectangle(0, -10, 26, 18, 0xf8fafc, 1)
      .setStrokeStyle(2, 0x0f172a);
    const plugDots = this.add
      .text(0, -11, ': :', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#0f172a',
      })
      .setOrigin(0.5);
    const plugLabel = this.add
      .text(0, 18, 'PLUG SOCKET', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#94a3b8',
      })
      .setOrigin(0.5);
    this.s1PlugContainer.add([this.s1PlugRing, plugBox, plugDots, plugLabel]);
    this.stageLayer.add(this.s1PlugContainer);

    // ---- 3 collectible items (iso positions, depth-sorted) ----
    for (const item of this.gameState.items) {
      const c = this.add.container(isoX(item.x, item.y), isoY(item.x, item.y));
      c.setDepth(depthOf(item.x, item.y));
      const ring = this.add
        .ellipse(0, 0, 52, 26, 0xfbbf24, 0.18)
        .setStrokeStyle(2, 0xfbbf24, 0.9);
      const texKey = `hostel-${item.id}`;
      const sprite = this.add.image(0, -14, texKey).setScale(1);
      const lbl = this.add
        .text(0, 16, item.label.toUpperCase(), {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#fef08a',
          backgroundColor: '#0f172a',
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
      0xfef3c7,
      0.08,
    );
    this.stageLayer.add(this.s1Glow);

    this.playerSprite = this.add
      .sprite(isoX(this.gameState.playerX, this.gameState.playerY), isoY(this.gameState.playerX, this.gameState.playerY), 'hostel-player')
      .setScale(1.15);
    this.stageLayer.add(this.playerSprite);
    this.setPlayer(this.playerSprite);

    // ---- HUD strips ----
    this.s1ChecklistText = this.add
      .text(CANVAS_WIDTH - 24, CANVAS_HEIGHT - 22, '[ ] Kettle   [ ] Maggi   [ ] Water', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef3c7',
        backgroundColor: '#0f172a',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(1, 0.5)
      .setDepth(820);
    this.stageLayer.add(this.s1ChecklistText);

    this.s1CreakHintText = this.add
      .text(CANVAS_WIDTH / 2, CANVAS_HEIGHT - 22, 'WASD / Arrows or Touch Stick to tiptoe', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(820);
    this.stageLayer.add(this.s1CreakHintText);
  }

  private renderStage1(_dt: number): void {
    const s = this.gameState;
    if (this.playerSprite) {
      this.playerSprite.setPosition(isoX(s.playerX, s.playerY), isoY(s.playerX, s.playerY));
      this.playerSprite.setDepth(depthOf(s.playerX, s.playerY));
      const bob = s.isMoving ? Math.sin(this.sceneClockMs / 90) * 2.5 : 0;
      this.playerSprite.setY(s.playerY + bob);
    }
    this.s1Glow.setPosition(s.playerX, s.playerY);

    // Update items visibility & pulse
    const pulse = 1 + Math.sin(this.sceneClockMs / 220) * 0.08;
    for (const item of s.items) {
      const container = this.s1ItemContainers.get(item.id);
      if (container) {
        container.setVisible(!item.collected);
        container.setScale(pulse);
      }
    }

    // Glow follows player (iso)
    if (this.s1Glow) {
      this.s1Glow.setPosition(
        isoX(s.playerX, s.playerY),
        isoY(s.playerX, s.playerY),
      );
    }

    // Update plug indicator
    const plugLabel = this.s1PlugContainer.list[3] as Phaser.GameObjects.Text;
    if (s.plugReady) {
      this.s1PlugRing.setFillStyle(0x10b981, 0.34).setStrokeStyle(4, 0x34d399, 1);
      this.s1PlugContainer.setScale(1 + Math.sin(this.sceneClockMs / 170) * 0.1);
      plugLabel.setText('PLUG IN NOW!').setColor('#34d399');
    } else {
      this.s1PlugRing.setFillStyle(0x334155, 0.2).setStrokeStyle(2, 0x64748b, 0.7);
      this.s1PlugContainer.setScale(1);
      plugLabel.setText('PLUG (NEED 3)').setColor('#94a3b8');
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
      .rectangle(CANVAS_WIDTH / 2, 136, 880, 108, 0x111827, 1)
      .setStrokeStyle(3, 0x334155);
    this.stageLayer.add(radarBg);

    const corridorLabel = this.add.text(56, 90, 'HOSTEL CORRIDOR RADAR (VISUAL FOOTSTEPS)', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#94a3b8',
    });
    this.stageLayer.add(corridorLabel);

    // Corridor track line
    const track = this.add
      .rectangle(390, 140, 620, 32, 0x1e293b, 1)
      .setStrokeStyle(2, 0x475569);
    const doorMarker = this.add
      .rectangle(684, 140, 44, 42, 0x7c2d12, 1)
      .setStrokeStyle(2, 0xfbbf24);
    const doorMarkerTxt = this.add
      .text(684, 140, 'YOUR\nDOOR', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fef3c7',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([track, doorMarker, doorMarkerTxt]);

    // Footstep visual markers along track
    this.s2StepIcons = [];
    for (let i = 0; i < 6; i++) {
      const stepTxt = this.add
        .text(130 + i * 94, 140, 'STEP', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#64748b',
        })
        .setOrigin(0.5);
      this.s2StepIcons.push(stepTxt);
      this.stageLayer.add(stepTxt);
    }

    // Moving Warden silhouette on corridor radar
    this.s2WardenIcon = this.add.container(110, 140);
    const wCone = this.add.triangle(32, 0, 0, 0, 46, -14, 46, 14, 0xfde047, 0.35);
    const wBody = this.add.circle(0, 0, 14, 0xef4444, 1).setStrokeStyle(2, 0xfef2f2);
    const wTxt = this.add
      .text(0, 0, 'W', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.s2WardenIcon.add([wCone, wBody, wTxt]);
    this.stageLayer.add(this.s2WardenIcon);

    // Proximity meter bar under corridor
    this.add.rectangle(390, 174, 620, 10, 0x0f172a, 1).setStrokeStyle(1, 0x334155);
    this.s2ProximityFill = this.add
      .rectangle(80, 174, 20, 8, 0x10b981, 1)
      .setOrigin(0, 0.5);
    this.stageLayer.add(this.s2ProximityFill);

    // Right status sign (shape + text + color)
    this.s2PatrolBadgeBg = this.add
      .rectangle(812, 138, 176, 72, 0x064e3b, 1)
      .setStrokeStyle(3, 0x34d399);
    this.s2PatrolBadgeText = this.add
      .text(812, 138, '[OK] SAFE\nHOLD TO BOIL', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#d1fae5',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([this.s2PatrolBadgeBg, this.s2PatrolBadgeText]);

    // 2. CENTER DESK & KETTLE SCENE (isometric diorama)
    const deskBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 330, 880, 230, 0x162033, 1)
      .setStrokeStyle(2, 0x334155);
    this.stageLayer.add(deskBg);

    // Iso desk box (extruded)
    const deskFaces = isoBoxFaces(300, 250, 360, 130, 40);
    const deskGfx = this.add.graphics();
    deskGfx.fillStyle(shadeColor(0x3b2618, 0.62), 1);
    deskGfx.fillPoints(deskFaces.left, true);
    deskGfx.fillStyle(shadeColor(0x3b2618, 0.8), 1);
    deskGfx.fillPoints(deskFaces.right, true);
    deskGfx.fillStyle(shadeColor(0x78350f, 1.15), 1);
    deskGfx.fillPoints(deskFaces.top, true);
    deskGfx.lineStyle(2, 0x0f172a, 0.9);
    deskGfx.strokePoints(deskFaces.top, true);
    this.stageLayer.add(deskGfx);

    // Student sprite peeking toward door (on the floor, left of desk)
    this.playerSprite = this.add.sprite(205, 380, 'hostel-player').setScale(2.1);
    const playerLbl = this.add
      .text(205, 424, 'YOU (LISTENING)', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);
    this.stageLayer.add([this.playerSprite, playerLbl]);
    this.setPlayer(this.playerSprite);

    // Maggi + Water props beside kettle (on desk top)
    const maggiProp = this.add.image(360, 296, 'hostel-maggi').setScale(1.35);
    const waterProp = this.add.image(600, 292, 'hostel-water').setScale(1.35);
    this.stageLayer.add([maggiProp, waterProp]);

    // Kettle centerpiece (on desk top)
    this.s2KettleGroup = this.add.container(480, 262);
    this.s2CoilGlow = this.add.circle(0, 34, 46, 0xf97316, 0.08);
    const kettleBase = this.add.rectangle(0, 42, 118, 18, 0x1e293b, 1).setStrokeStyle(2, 0x475569);
    const kettleImg = this.add.image(0, -2, 'hostel-kettle').setScale(2.6);
    this.s2KettleGroup.add([this.s2CoilGlow, kettleBase, kettleImg]);
    this.stageLayer.add(this.s2KettleGroup);

    // Whistle alert text
    this.s2WhistleText = this.add
      .text(480, 240, '!! WHISTLE ALERT — RELEASE NOW !!', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#fef2f2',
        backgroundColor: '#b91c1c',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.stageLayer.add(this.s2WhistleText);

    // Boil Progress Bar (right side of desk panel)
    const boilTitle = this.add
      .text(775, 250, 'BOIL PROGRESS', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fbbf24',
      })
      .setOrigin(0.5);
    const boilBg = this.add
      .rectangle(775, 294, 210, 34, 0x0f172a, 1)
      .setStrokeStyle(3, 0x475569);
    this.s2BoilFill = this.add
      .rectangle(672, 294, 0, 28, 0xf59e0b, 1)
      .setOrigin(0, 0.5);
    this.s2BoilText = this.add
      .text(775, 294, '0%', {
        fontFamily: 'monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const boilNote = this.add
      .text(775, 336, 'Reach 100% before\ntime runs out!', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        color: '#94a3b8',
        align: 'center',
      })
      .setOrigin(0.5);
    this.stageLayer.add([boilTitle, boilBg, this.s2BoilFill, this.s2BoilText, boilNote]);

    // 3. HUGE BOTTOM HOLD BUTTON (>= 64px tall for touch & mouse!)
    this.s2ActionBtnBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 488, 420, 64, 0xd97706, 1)
      .setStrokeStyle(3, 0xfef3c7)
      .setInteractive({ useHandCursor: true });
    this.s2ActionBtnText = this.add
      .text(CANVAS_WIDTH / 2, 488, 'HOLD [SPACE] OR HOLD HERE TO BOIL', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.s2ActionBtnBg.on('pointerdown', () => {
      this.pointerHoldingAction = true;
    });
    this.s2ActionBtnBg.on('pointerup', () => {
      this.pointerHoldingAction = false;
    });
    this.s2ActionBtnBg.on('pointerout', () => {
      this.pointerHoldingAction = false;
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
        step.setColor(idx >= 3 ? '#f87171' : '#64748b');
        step.setText(idx === activeStepIdx ? 'THUMP!' : 'STEP');
      } else if (s.wardenPatrolPhase === 'approaching') {
        step.setColor(idx === activeStepIdx ? '#fbbf24' : '#475569');
        step.setText(idx === activeStepIdx ? 'STEP!' : 'step');
      } else {
        step.setColor('#334155');
        step.setText('·');
      }
    });

    // Corridor status badge (shape + text + color)
    if (s.wardenPatrolPhase === 'near') {
      this.s2PatrolBadgeBg.setFillStyle(0x7f1d1d, 1).setStrokeStyle(3, 0xf87171);
      this.s2PatrolBadgeText.setText('[STOP] AT DOOR!\nRELEASE NOW!').setColor('#fee2e2');
      this.s2ProximityFill.setFillStyle(0xef4444, 1);
      this.sfx.playFootstep(this.sceneClockMs, true);
    } else if (s.wardenPatrolPhase === 'approaching') {
      this.s2PatrolBadgeBg.setFillStyle(0x78350f, 1).setStrokeStyle(3, 0xfbbf24);
      this.s2PatrolBadgeText.setText('[!] FOOTSTEPS\nGET READY...').setColor('#fef3c7');
      this.s2ProximityFill.setFillStyle(0xf59e0b, 1);
      this.sfx.playFootstep(this.sceneClockMs, false);
    } else {
      this.s2PatrolBadgeBg.setFillStyle(0x064e3b, 1).setStrokeStyle(3, 0x34d399);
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
        262 + Math.cos(this.sceneClockMs / 30) * (shake * 0.5),
      );
      this.s2CoilGlow.setFillStyle(0xf97316, 0.45);
      this.s2ActionBtnBg.setFillStyle(0xea580c, 1);
      this.s2ActionBtnText.setText('BOILING... (RELEASE TO STOP)');

      this.s2SteamTimer += dt;
      if (this.s2SteamTimer >= 0.16) {
        this.s2SteamTimer = 0;
        const puff = this.add
          .circle(480 + Phaser.Math.Between(-24, 24), 204, Phaser.Math.Between(6, 12), 0xf8fafc, 0.55)
          .setDepth(400);
        this.fxLayer.add(puff);
        this.tweens.add({
          targets: puff,
          y: 150,
          alpha: 0,
          scale: 1.9,
          duration: 600,
          onComplete: () => puff.destroy(),
        });
      }
    } else {
      this.s2KettleGroup.setPosition(480, 262);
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
    // Backdrop room frame
    const bg = this.add
      .rectangle(CANVAS_WIDTH / 2, 268, 896, 360, 0x111827, 1)
      .setStrokeStyle(2, 0x334155);
    this.stageLayer.add(bg);

    // 1. TOP-CENTER HOSTEL DOOR & WARDEN WARNING PANEL
    this.s3DoorPanel = this.add
      .rectangle(CANVAS_WIDTH / 2, 134, 152, 86, 0x451a03, 1)
      .setStrokeStyle(3, 0x92400e);
    const doorKnob = this.add.circle(CANVAS_WIDTH / 2 + 52, 136, 5, 0xfbbf24);
    const doorLbl = this.add
      .text(CANVAS_WIDTH / 2, 108, 'HOSTEL DOOR', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fde68a',
      })
      .setOrigin(0.5);

    // Flashlight sweep cone (visible only when warden opens door)
    this.s3DoorCone = this.add
      .triangle(CANVAS_WIDTH / 2, 240, 0, -90, -140, 120, 140, 120, 0xfde047, 0.25)
      .setVisible(false);

    this.s3DoorStatusBg = this.add
      .rectangle(CANVAS_WIDTH / 2, 142, 260, 40, 0x064e3b, 0.95)
      .setStrokeStyle(2, 0x34d399);
    this.s3DoorStatusText = this.add
      .text(CANVAS_WIDTH / 2, 138, '[OK] DOOR CLOSED', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#d1fae5',
      })
      .setOrigin(0.5);

    const doorBarBg = this.add.rectangle(CANVAS_WIDTH / 2, 156, 236, 6, 0x0f172a, 1);
    this.s3DoorCountdownFill = this.add
      .rectangle(CANVAS_WIDTH / 2 - 118, 156, 0, 6, 0xfbbf24, 1)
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
    const deskFaces3 = isoBoxFaces(360, 268, 240, 110, 36);
    const deskGfx3 = this.add.graphics();
    deskGfx3.fillStyle(shadeColor(0x3b2618, 0.62), 1);
    deskGfx3.fillPoints(deskFaces3.left, true);
    deskGfx3.fillStyle(shadeColor(0x3b2618, 0.8), 1);
    deskGfx3.fillPoints(deskFaces3.right, true);
    deskGfx3.fillStyle(shadeColor(0x78350f, 1.15), 1);
    deskGfx3.fillPoints(deskFaces3.top, true);
    deskGfx3.lineStyle(2, 0x0f172a, 0.9);
    deskGfx3.strokePoints(deskFaces3.top, true);
    this.stageLayer.add(deskGfx3);

    this.playerSprite = this.add.sprite(CANVAS_WIDTH / 2 - 150, 330, 'hostel-player').setScale(1.8);
    this.stageLayer.add(this.playerSprite);
    this.setPlayer(this.playerSprite);

    // Visible Kettle + Steaming Maggi bowl
    this.s3KettleNormal = this.add.container(CANVAS_WIDTH / 2 + 26, 316);
    const kImg = this.add.image(-16, -6, 'hostel-kettle').setScale(1.7);
    const bowl = this.add
      .arc(46, 8, 22, 0, 180, false, 0xfacc15, 1)
      .setStrokeStyle(3, 0x92400e);
    const bowlLbl = this.add
      .text(14, 34, 'HOT MAGGI + KETTLE', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef08a',
      })
      .setOrigin(0.5);
    this.s3KettleNormal.add([kImg, bowl, bowlLbl]);
    this.stageLayer.add(this.s3KettleNormal);

    // Hidden under hostel blanket
    this.s3KettleBlanket = this.add.container(CANVAS_WIDTH / 2 + 26, 316).setVisible(false);
    const blanket = this.add
      .rectangle(14, 2, 148, 62, 0x1d4ed8, 1)
      .setStrokeStyle(3, 0x93c5fd);
    const blanketTxt = this.add
      .text(14, 2, 'HIDDEN UNDER BLANKET\n"Just sleeping sir! Zzz"', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#eff6ff',
        align: 'center',
      })
      .setOrigin(0.5);
    this.s3KettleBlanket.add([blanket, blanketTxt]);
    this.stageLayer.add(this.s3KettleBlanket);

    this.s3MatesFedText = this.add
      .text(CANVAS_WIDTH / 2, 410, 'Mates Fed: 0  ·  Tap mates (or keys 1-4) to share a bite', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);
    this.stageLayer.add(this.s3MatesFedText);

    // 3. FOUR HOSTEL MATE SLOTS (Large touch targets >= 100px tall!)
    const slotCoords: Array<{ slotIndex: 0 | 1 | 2 | 3; x: number; y: number; title: string }> = [
      { slotIndex: 0, x: 162, y: 186, title: '[1] LEFT WINDOW' },
      { slotIndex: 1, x: 162, y: 332, title: '[2] TOP BUNK' },
      { slotIndex: 2, x: 798, y: 186, title: '[3] RIGHT WINDOW' },
      { slotIndex: 3, x: 798, y: 332, title: '[4] BALCONY' },
    ];

    this.s3MateSlots = slotCoords.map((cfg) => {
      const container = this.add.container(cfg.x, cfg.y).setVisible(false);
      const bgCard = this.add
        .rectangle(0, 0, 212, 114, 0x1e293b, 1)
        .setStrokeStyle(3, 0xf59e0b);
      const nameText = this.add
        .text(-94, -44, cfg.title, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#fbbf24',
        })
        .setOrigin(0, 0.5);
      const urgentBadge = this.add
        .text(94, -44, 'TAP!', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: '#10b981',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0.5);
      const lineText = this.add
        .text(0, -4, '"Bro is that Maggi??"', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f8fafc',
          align: 'center',
          wordWrap: { width: 192 },
        })
        .setOrigin(0.5);
      const barBg = this.add
        .rectangle(0, 36, 184, 14, 0x0f172a, 1)
        .setStrokeStyle(1, 0x475569);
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
        fontFamily: 'system-ui, sans-serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.s3ActionBtnBg.on('pointerdown', () => {
      this.pointerHoldingAction = true;
    });
    this.s3ActionBtnBg.on('pointerup', () => {
      this.pointerHoldingAction = false;
    });
    this.s3ActionBtnBg.on('pointerout', () => {
      this.pointerHoldingAction = false;
    });

    this.stageLayer.add([this.s3ActionBtnBg, this.s3ActionBtnText]);
  }

  private renderStage3(_dt: number): void {
    const s = this.gameState;

    // Update Door & Warden visuals
    if (s.wardenDoorPhase === 'warning') {
      const flash = Math.floor(this.sceneClockMs / 150) % 2 === 0;
      this.s3DoorPanel.setFillStyle(flash ? 0x92400e : 0x451a03, 1).setStrokeStyle(4, 0xfbbf24);
      this.s3DoorCone.setVisible(false);
      this.s3DoorStatusBg.setFillStyle(0x78350f, 1).setStrokeStyle(3, 0xfbbf24);
      this.s3DoorStatusText
        .setText(`[!] KNOCK! OPENING IN ${s.wardenDoorPhaseRemaining.toFixed(1)}s`)
        .setColor('#fef3c7');
      const frac = Math.min(1, s.wardenDoorPhaseRemaining / 1.8);
      this.s3DoorCountdownFill.setSize(frac * 236, 6).setFillStyle(0xfbbf24, 1);
    } else if (s.wardenDoorPhase === 'open') {
      this.s3DoorPanel.setFillStyle(0xfef08a, 1).setStrokeStyle(4, 0xef4444);
      this.s3DoorCone.setVisible(true);
      this.s3DoorCone.setAngle(Math.sin(this.sceneClockMs / 180) * 14);
      this.s3DoorStatusBg.setFillStyle(0x7f1d1d, 1).setStrokeStyle(3, 0xf87171);
      this.s3DoorStatusText
        .setText(s.isHiding ? '[OK] HIDDEN — HOLD STILL!' : '[X] DOOR OPEN — HIDE NOW!')
        .setColor('#fee2e2');
      const frac = Math.min(1, s.wardenDoorPhaseRemaining / 2.4);
      this.s3DoorCountdownFill.setSize(frac * 236, 6).setFillStyle(0xef4444, 1);
    } else {
      this.s3DoorPanel.setFillStyle(0x451a03, 1).setStrokeStyle(3, 0x92400e);
      this.s3DoorCone.setVisible(false);
      this.s3DoorStatusBg.setFillStyle(0x064e3b, 1).setStrokeStyle(2, 0x34d399);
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
        ui.bg.setStrokeStyle(3, 0x64748b);
        ui.barFill.setFillStyle(0x64748b, 1);
        ui.urgentBadge.setText('DUCKING').setBackgroundColor('#475569');
      } else if (ratio < 0.35) {
        ui.bg.setStrokeStyle(4, 0xef4444);
        ui.barFill.setFillStyle(0xef4444, 1);
        ui.urgentBadge.setText('! SHOUTING').setBackgroundColor('#dc2626');
      } else if (ratio < 0.65) {
        ui.bg.setStrokeStyle(3, 0xf59e0b);
        ui.barFill.setFillStyle(0xf59e0b, 1);
        ui.urgentBadge.setText('TAP!').setBackgroundColor('#d97706');
      } else {
        ui.bg.setStrokeStyle(3, 0x34d399);
        ui.barFill.setFillStyle(0x22c55e, 1);
        ui.urgentBadge.setText('TAP!').setBackgroundColor('#059669');
      }
    }
  }

  private renderHud(): void {
    const s = this.gameState;

    const stageLabel = this.isDemo
      ? 'DEMO · STAGE 2 / 3'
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
    this.hudTimerText.setColor(s.stageTimeRemaining <= 8 ? '#f87171' : '#f8fafc');

    // Noise meter
    const noiseInt = Math.round(s.noise);
    const noiseRatio = s.noise / NOISE_MAX;
    const peakRatio = s.peakNoise / NOISE_MAX;

    this.hudNoiseFill.setSize(noiseRatio * 244, 16);
    this.hudNoisePeakMark.setX(694 + peakRatio * 244);

    let levelLabel = 'QUIET';
    let colorHex = 0x10b981;
    let textColor = '#34d399';
    if (s.noise >= 75) {
      levelLabel = 'DANGER!';
      colorHex = 0xef4444;
      textColor = '#f87171';
    } else if (s.noise >= 45) {
      levelLabel = 'LOUD';
      colorHex = 0xf59e0b;
      textColor = '#fbbf24';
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
            this.spawnFloatingText(ev.x, ev.y - 22, 'CREAK! +NOISE', '#f87171');
          }
          break;
        case 'item_collected':
          this.sfx.playPickup();
          if (ev.x !== undefined && ev.y !== undefined) {
            this.spawnFloatingText(ev.x, ev.y - 24, `GOT ${(ev.label ?? '').toUpperCase()}!`, '#34d399');
          }
          break;
        case 'stage_cleared':
          this.sfx.playStageClear();
          break;
        case 'warden_warning':
          this.sfx.playDoorKnock();
          this.spawnFloatingText(CANVAS_WIDTH / 2, 182, 'KNOCK KNOCK! HOLD HIDE!', '#fbbf24');
          break;
        case 'warden_door_open':
          this.sfx.playDoorOpen();
          break;
        case 'mate_fed': {
          this.sfx.playMateFed();
          const slot = this.s3MateSlots.find((m) => m.slotIndex === ev.slotIndex);
          if (slot) {
            this.spawnFloatingText(slot.x, slot.y - 20, ev.label ?? 'W bro!', '#34d399');
          }
          break;
        }
        case 'mate_shouted': {
          this.sfx.playMateShout();
          const slot = this.s3MateSlots.find((m) => m.slotIndex === ev.slotIndex);
          if (slot) {
            this.spawnFloatingText(slot.x, slot.y - 20, 'MAGGI ALERT! +34 NOISE', '#f87171');
          }
          break;
        }
        default:
          break;
      }
    }
  }
}
