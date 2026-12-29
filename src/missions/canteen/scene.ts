import Phaser from 'phaser';
import { MissionScene, type MissionResult } from '../../core/mission';
import {
  BOSS_GRABS_REQUIRED,
  ITEM_LABELS,
  ITEM_SHORT_KEYS,
  ITEM_TYPES,
  STATION_DURATION_MS,
  createInitialState,
  getMissingOrderItems,
  hasWrongTrayItem,
  ordersMatch,
  selectTicket,
  serveOrGrab,
  stepGame,
  useStation,
  type CanteenState,
  type FeedbackTone,
  type ItemType,
  type TicketState,
} from './logic';

const WIDTH = 960;
const HEIGHT = 540;
/** 50 Hz tick driven by Phaser's scene clock (pauses automatically during Random Events). */
const TICK_MS = 20;
const READY_FLASH_MS = 1800;
const STEAM_ITEMS: ReadonlySet<ItemType> = new Set(['chai', 'momos', 'maggi']);

const STUDENT_KEYS = [
  'canteen-student-1',
  'canteen-student-2',
  'canteen-student-3',
  'canteen-student-4',
  'canteen-student-5',
] as const;

type Expression = 'happy' | 'impatient' | 'worried' | 'cheer' | 'sad';

/** Warm, flat, cozy indie-game NSUT canteen palette. */
const COLORS = {
  wallCream: 0xf5e6d3,
  wallSand: 0xe8d5bc,
  woodWalnut: 0x8b5e3c,
  woodCinnamon: 0x6b4226,
  amber: 0xd97736,
  terracotta: 0xc85a32,
  paper: 0xfff8ee,
  paperDim: 0xe8d5bc,
  paperShadow: 0xcab293,
  espresso: 0x3a261a,
  sage: 0x4f7a4c,
  chutney: 0x6b9b5e,
  brick: 0xb84336,
  steel: 0xc7c1b5,
  steelDark: 0x989184,
  sweat: 0xd6eaf2,
  stationBrewBg: 0xf6e2c6,
  stationInstantBg: 0xfbf0dc,
  stationReadyBg: 0x6b9b5e,
  stationReadyFlashBg: 0x4f7a4c,
  textInk: '#3a261a',
  textMuted: '#6b4f3a',
  textCream: '#fff8ee',
  textAmber: '#b85a1c',
  textSage: '#355c32',
  textBrick: '#8f2c22',
} as const;

const ITEM_ACCENT: Record<ItemType, number> = {
  chai: 0xd97736,
  momos: 0x989184,
  biscuit: 0xd4954d,
  maggi: 0xc85a32,
  cold_coffee: 0x8b5e3c,
  patties: 0xd89a48,
  bread_pakora: 0x6b9b5e,
};

const STATION_GRID_ITEMS: ReadonlyArray<{ item: ItemType; col: 0 | 1 | 2 | 3; row: 0 | 1 }> = [
  { item: 'chai', col: 0, row: 0 },
  { item: 'momos', col: 1, row: 0 },
  { item: 'biscuit', col: 2, row: 0 },
  { item: 'maggi', col: 3, row: 0 },
  { item: 'cold_coffee', col: 0, row: 1 },
  { item: 'patties', col: 1, row: 1 },
  { item: 'bread_pakora', col: 2, row: 1 },
];

// Top counter window slots (3 students side-by-side)
const SLOT_XS = [165, 480, 795] as const;
const SLOT_W = 296;
const STUDENT_OFFSET_X = -96;
const STUDENT_BASE_Y = 198;
const BUBBLE_OFFSET_X = 46;
const BUBBLE_Y = 166;
const BUBBLE_W = 186;
const BUBBLE_H = 98;
const TRAY_Y = 274;
const TRAY_H = 48; // >= 48 px minimum touch target

// Bottom 2-row counter grid (every button 216 x 90 px)
const BTN_W = 216;
const BTN_H = 90;
const COL_XS = [132, 364, 596, 828] as const;
const ROW_YS = [381, 483] as const;

// Stage 3 boss wooden rail geometry
const BOSS_BAR_X = 80;
const BOSS_BAR_W = 800;
const BOSS_BAR_Y = 352;
const BOSS_BAR_H = 54;
const CROWD_BAR_W = 320;
const CROWD_BAR_H = 26;

interface BubbleOrderRowUI {
  bg: Phaser.GameObjects.Rectangle;
  accentBar: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  keyCapBg: Phaser.GameObjects.Rectangle;
  keyCapText: Phaser.GameObjects.Text;
}

interface CustomerSlotUI {
  slot: 0 | 1 | 2;
  cx: number;
  currentTicketId: number | null;
  currentStudentKey: string;
  currentExpression: Expression | null;
  slideOffsetY: number;
  slideAlpha: number;
  hitZone: Phaser.GameObjects.Rectangle;
  studentContainer: Phaser.GameObjects.Container;
  studentSprite: Phaser.GameObjects.Image;
  faceGfx: Phaser.GameObjects.Graphics;
  bubbleContainer: Phaser.GameObjects.Container;
  bubbleShadow: Phaser.GameObjects.Rectangle;
  bubbleBg: Phaser.GameObjects.Rectangle;
  bubbleTail: Phaser.GameObjects.Triangle;
  singleRow: {
    icon: Phaser.GameObjects.Image;
    name: Phaser.GameObjects.Text;
    keyBg: Phaser.GameObjects.Rectangle;
    keyText: Phaser.GameObjects.Text;
    doneCheck: Phaser.GameObjects.Text;
  };
  dualRows: [BubbleOrderRowUI, BubbleOrderRowUI];
  barTrack: Phaser.GameObjects.Rectangle;
  barFill: Phaser.GameObjects.Rectangle;
  timeText: Phaser.GameObjects.Text;
  counterPlate: Phaser.GameObjects.Rectangle;
  counterPlateHighlight: Phaser.GameObjects.Rectangle;
  slotKeyBg: Phaser.GameObjects.Rectangle;
  slotKeyText: Phaser.GameObjects.Text;
  activeBadge: Phaser.GameObjects.Text;
  trayGroup: Phaser.GameObjects.Container;
  trayBox: Phaser.GameObjects.Rectangle;
  trayLabel: Phaser.GameObjects.Text;
  emptyLabel: Phaser.GameObjects.Text;
}

interface StationButtonUI {
  x: number;
  y: number;
  shadow: Phaser.GameObjects.Rectangle;
  glowRing: Phaser.GameObjects.Rectangle;
  bg: Phaser.GameObjects.Rectangle;
  coaster: Phaser.GameObjects.Arc;
  icon: Phaser.GameObjects.Image;
  keyBadge: Phaser.GameObjects.Rectangle;
  keyLabel: Phaser.GameObjects.Text;
  durLabel: Phaser.GameObjects.Text;
  titleLabel: Phaser.GameObjects.Text;
  statusLabel: Phaser.GameObjects.Text;
  barTrack: Phaser.GameObjects.Rectangle;
  barFill: Phaser.GameObjects.Rectangle;
}

export class CanteenScene extends MissionScene {
  private state!: CanteenState;
  private finished = false;
  private tickEvent?: Phaser.Time.TimerEvent;
  private keys: Phaser.Input.Keyboard.Key[] = [];
  private activeFloats = new Set<Phaser.GameObjects.Text>();
  private activeSteam = new Set<Phaser.GameObjects.Arc>();
  private activeReactions = new Set<Phaser.GameObjects.Container>();
  private pulseTimeMs = 0;
  private readyFlashMs!: Record<ItemType, number>;
  private steamCooldownMs!: Record<ItemType, number>;

  // Shared HUD
  private hudStageText!: Phaser.GameObjects.Text;
  private hudTimerText!: Phaser.GameObjects.Text;
  private hudScoreText!: Phaser.GameObjects.Text;
  private feedbackBg!: Phaser.GameObjects.Rectangle;
  private feedbackAccent!: Phaser.GameObjects.Rectangle;
  private feedbackText!: Phaser.GameObjects.Text;

  // Stage 1 & 2 (Counter & Kitchen)
  private kitchenObjects: Phaser.GameObjects.GameObject[] = [];
  private customerSlots: CustomerSlotUI[] = [];
  private stationButtons!: Record<ItemType, StationButtonUI>;
  private serveX = COL_XS[3];
  private serveY = ROW_YS[1];
  private serveShadow!: Phaser.GameObjects.Rectangle;
  private serveGlow!: Phaser.GameObjects.Rectangle;
  private serveBg!: Phaser.GameObjects.Rectangle;
  private serveKeyText!: Phaser.GameObjects.Text;
  private serveTitleText!: Phaser.GameObjects.Text;
  private serveStatusText!: Phaser.GameObjects.Text;

  // Stage 3 (Boss: The Last Samosa)
  private bossObjects: Phaser.GameObjects.GameObject[] = [];
  private bossTapZone!: Phaser.GameObjects.Rectangle;
  private bossSamosaHalo!: Phaser.GameObjects.Arc;
  private bossSamosaImg!: Phaser.GameObjects.Image;
  private bossGrabPips: Phaser.GameObjects.Arc[] = [];
  private bossGrabProgressText!: Phaser.GameObjects.Text;
  private bossCrowdPctText!: Phaser.GameObjects.Text;
  private bossCrowdBarFill!: Phaser.GameObjects.Rectangle;
  private bossCrowdStatusText!: Phaser.GameObjects.Text;
  private bossCrowdDots: Phaser.GameObjects.Arc[] = [];
  private bossHandsContainer!: Phaser.GameObjects.Container;
  private bossZoneRect!: Phaser.GameObjects.Rectangle;
  private bossZoneLabel!: Phaser.GameObjects.Text;
  private bossMarker!: Phaser.GameObjects.Rectangle;
  private bossMarkerStripe!: Phaser.GameObjects.Rectangle;
  private bossMarkerPtr!: Phaser.GameObjects.Triangle;
  private bossRoundText!: Phaser.GameObjects.Text;
  private bossGrabGlow!: Phaser.GameObjects.Rectangle;
  private bossGrabBg!: Phaser.GameObjects.Rectangle;
  private bossGrabTitle!: Phaser.GameObjects.Text;
  private bossGrabSub!: Phaser.GameObjects.Text;

  preload(): void {
    // Food icons
    this.load.image('canteen-chai', 'assets/missions/canteen/chai.svg');
    this.load.image('canteen-momos', 'assets/missions/canteen/momos.svg');
    this.load.image('canteen-biscuit', 'assets/missions/canteen/biscuit.svg');
    this.load.image('canteen-maggi', 'assets/missions/canteen/maggi.svg');
    this.load.image('canteen-cold_coffee', 'assets/missions/canteen/cold_coffee.svg');
    this.load.image('canteen-patties', 'assets/missions/canteen/patties.svg');
    this.load.image('canteen-bread_pakora', 'assets/missions/canteen/bread_pakora.svg');
    this.load.image('canteen-samosa', 'assets/missions/canteen/samosa.svg');

    // Fictional NSUT student customers
    this.load.image('canteen-student-1', 'assets/missions/canteen/student-1.svg');
    this.load.image('canteen-student-2', 'assets/missions/canteen/student-2.svg');
    this.load.image('canteen-student-3', 'assets/missions/canteen/student-3.svg');
    this.load.image('canteen-student-4', 'assets/missions/canteen/student-4.svg');
    this.load.image('canteen-student-5', 'assets/missions/canteen/student-5.svg');
  }

  create(): void {
    this.finished = false;
    this.keys = [];
    this.kitchenObjects = [];
    this.bossObjects = [];
    this.customerSlots = [];
    this.bossGrabPips = [];
    this.bossCrowdDots = [];
    this.activeFloats.clear();
    this.activeSteam.clear();
    this.activeReactions.clear();
    this.pulseTimeMs = 0;
    this.readyFlashMs = {
      chai: 0,
      momos: 0,
      biscuit: 0,
      maggi: 0,
      cold_coffee: 0,
      patties: 0,
      bread_pakora: 0,
    };
    this.steamCooldownMs = {
      chai: 0,
      momos: 0,
      biscuit: 0,
      maggi: 0,
      cold_coffee: 0,
      patties: 0,
      bread_pakora: 0,
    };

    // Start at Stage 1 normally, or Stage 3 in Demo Mode (isDemo = true finishes after Stage 3).
    this.state = createInitialState({
      startStage: this.startStage,
      isDemo: this.isDemo,
    });

    this.cameras.main.setBackgroundColor(COLORS.wallCream);
    this.buildBackdrop();
    this.buildSharedHud();
    this.buildKitchenLayout();
    this.buildBossLayout();
    this.bindInput();

    this.stageStarted(this.state.stage);
    this.render();

    // Use Phaser's scene clock (this.time.addEvent) so Random Events pause timers and pulses cleanly.
    this.tickEvent = this.time.addEvent({
      delay: TICK_MS,
      loop: true,
      callback: this.onTick,
      callbackScope: this,
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  private addKitchen<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.kitchenObjects.push(obj);
    return obj;
  }

  private addBoss<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.bossObjects.push(obj);
    return obj;
  }

  private studentKeyForTicket(ticketId: number): string {
    const idx = Math.abs(ticketId) % STUDENT_KEYS.length;
    return STUDENT_KEYS[idx] ?? 'canteen-student-1';
  }

  private drawExpression(g: Phaser.GameObjects.Graphics, expr: Expression): void {
    g.clear();

    if (expr === 'happy') {
      // Calm dot eyes + warm gentle smile
      g.fillStyle(COLORS.espresso, 1);
      g.fillCircle(-10, -2, 2.7);
      g.fillCircle(10, -2, 2.7);
      g.lineStyle(2.3, COLORS.espresso, 1);
      g.beginPath();
      g.arc(0, 7, 7, 0.2, Math.PI - 0.2, false);
      g.strokePath();
    } else if (expr === 'cheer') {
      // Happy ^ ^ eyes + big open grin + tiny cheek sparkles
      g.lineStyle(2.5, COLORS.espresso, 1);
      g.beginPath();
      g.arc(-10, 0, 4.5, Math.PI + 0.3, -0.3, false);
      g.strokePath();
      g.beginPath();
      g.arc(10, 0, 4.5, Math.PI + 0.3, -0.3, false);
      g.strokePath();
      g.fillStyle(COLORS.brick, 1);
      g.beginPath();
      g.arc(0, 8, 8, 0, Math.PI, false);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.fillStyle(COLORS.amber, 1);
      g.fillCircle(-24, -14, 2.5);
      g.fillCircle(24, -16, 2.5);
    } else if (expr === 'impatient') {
      // Slightly narrowed brows + flat eyes + straight mouth + sweat drop
      g.lineStyle(2.2, COLORS.espresso, 1);
      g.beginPath();
      g.moveTo(-14, -8);
      g.lineTo(-6, -6);
      g.moveTo(14, -8);
      g.lineTo(6, -6);
      g.strokePath();
      g.fillStyle(COLORS.espresso, 1);
      g.fillRect(-13, -3, 6, 3);
      g.fillRect(7, -3, 6, 3);
      g.beginPath();
      g.moveTo(-6, 11);
      g.lineTo(6, 10);
      g.strokePath();
      // Sweat drop
      g.fillStyle(COLORS.sweat, 1);
      g.lineStyle(1.6, COLORS.espresso, 1);
      g.fillTriangle(21, -20, 17, -11, 25, -11);
      g.fillCircle(21, -10, 4);
      g.strokeCircle(21, -10, 4);
    } else if (expr === 'worried') {
      // Wide O eyes + raised worried brows + wavy mouth + bigger sweat drop
      g.lineStyle(2.2, COLORS.espresso, 1);
      g.beginPath();
      g.moveTo(-14, -9);
      g.lineTo(-7, -12);
      g.moveTo(14, -9);
      g.lineTo(7, -12);
      g.strokePath();
      g.fillStyle(COLORS.paper, 1);
      g.fillCircle(-10, -2, 4.2);
      g.strokeCircle(-10, -2, 4.2);
      g.fillCircle(10, -2, 4.2);
      g.strokeCircle(10, -2, 4.2);
      g.fillStyle(COLORS.espresso, 1);
      g.fillCircle(-10, -2, 1.9);
      g.fillCircle(10, -2, 1.9);
      g.beginPath();
      g.moveTo(-7, 11);
      g.lineTo(-3, 8);
      g.lineTo(1, 12);
      g.lineTo(5, 8);
      g.lineTo(8, 11);
      g.strokePath();
      // Sweat drop
      g.fillStyle(COLORS.sweat, 1);
      g.lineStyle(1.8, COLORS.espresso, 1);
      g.fillTriangle(22, -22, 17, -11, 27, -11);
      g.fillCircle(22, -10, 4.8);
      g.strokeCircle(22, -10, 4.8);
    } else {
      // Sad / disappointed when ticket expired
      g.lineStyle(2.3, COLORS.espresso, 1);
      g.beginPath();
      g.moveTo(-14, -5);
      g.lineTo(-7, -8);
      g.moveTo(14, -5);
      g.lineTo(7, -8);
      g.strokePath();
      g.beginPath();
      g.moveTo(-13, -1);
      g.lineTo(-7, -1);
      g.moveTo(7, -1);
      g.lineTo(13, -1);
      g.strokePath();
      g.beginPath();
      g.arc(0, 16, 7, Math.PI + 0.3, -0.3, false);
      g.strokePath();
    }
  }

  private buildBackdrop(): void {
    const g = this.add.graphics();

    // Soft cream canteen interior wall behind the pass-through window
    g.fillStyle(COLORS.wallCream, 1);
    g.fillRect(0, 0, WIDTH, 314);
    g.fillStyle(COLORS.wallSand, 0.42);
    for (let x = 0; x < WIDTH; x += 64) {
      g.fillRect(x, 48, 28, 210);
    }

    // Subtle warm window arch dividers separating the 3 customer spots
    g.fillStyle(0xdec7aa, 0.65);
    g.fillRect(322, 96, 4, 152);
    g.fillRect(634, 96, 4, 152);

    // Cozy bunting triangles tucked at the upper corners
    const flagColors = [COLORS.terracotta, COLORS.amber, COLORS.chutney];
    for (let i = 0; i < 4; i += 1) {
      const lx = 18 + i * 26;
      const rx = WIDTH - 18 - i * 26;
      g.fillStyle(flagColors[i % flagColors.length]!, 0.42);
      g.fillTriangle(lx, 50, lx + 22, 50, lx + 11, 68);
      g.fillTriangle(rx, 50, rx - 22, 50, rx - 11, 68);
    }

    // Warm toasted walnut counter surface underneath the bottom controls
    g.fillStyle(COLORS.woodWalnut, 1);
    g.fillRect(0, 314, WIDTH, HEIGHT - 314);
    g.fillStyle(COLORS.woodCinnamon, 0.42);
    for (let y = 336; y < HEIGHT; y += 26) {
      g.fillRect(0, y, WIDTH, 5);
    }

    // Pass-through shadow below counter rail
    g.fillStyle(COLORS.espresso, 0.22);
    g.fillRect(0, 326, WIDTH, 8);
  }

  private buildSharedHud(): void {
    // Top cinnamon wood header bar (960 x 48)
    this.add
      .rectangle(WIDTH / 2, 24, WIDTH, 48, COLORS.woodCinnamon)
      .setStrokeStyle(3, COLORS.espresso);

    this.add.circle(12, 24, 3, 0xd4a36a);
    this.add.circle(WIDTH - 12, 24, 3, 0xd4a36a);

    this.hudStageText = this.add
      .text(24, 24, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: COLORS.textCream,
      })
      .setOrigin(0, 0.5);

    this.hudTimerText = this.add
      .text(WIDTH / 2, 24, '', {
        fontFamily: 'monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: COLORS.textCream,
      })
      .setOrigin(0.5, 0.5);

    this.hudScoreText = this.add
      .text(WIDTH - 24, 24, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.textCream,
      })
      .setOrigin(1, 0.5);

    // Dynamic next-step paper banner
    this.add
      .rectangle(WIDTH / 2 + 2, 77, WIDTH - 48, 36, COLORS.paperShadow, 0.85)
      .setOrigin(0.5, 0.5);

    this.feedbackBg = this.add
      .rectangle(WIDTH / 2, 74, WIDTH - 48, 36, COLORS.paper)
      .setStrokeStyle(3, COLORS.espresso);

    this.feedbackAccent = this.add
      .rectangle(24 + 5, 74, 10, 32, COLORS.amber)
      .setOrigin(0.5, 0.5);

    this.feedbackText = this.add
      .text(WIDTH / 2 + 4, 74, '', {
        fontFamily: 'sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.textInk,
      })
      .setOrigin(0.5, 0.5);
  }

  private buildBubbleOrderRow(y: number): BubbleOrderRowUI {
    const rowW = BUBBLE_W - 14;
    const bg = this.add
      .rectangle(0, y, rowW, 39, COLORS.wallCream)
      .setStrokeStyle(1.8, COLORS.espresso);
    const accentBar = this.add
      .rectangle(-rowW / 2 + 4, y, 6, 35, COLORS.amber)
      .setOrigin(0.5, 0.5);
    const icon = this.add
      .image(-rowW / 2 + 26, y, 'canteen-chai')
      .setDisplaySize(30, 30);
    const label = this.add
      .text(6, y, '', {
        fontFamily: 'sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.textInk,
      })
      .setOrigin(0.5, 0.5);
    const keyCapBg = this.add
      .rectangle(rowW / 2 - 16, y, 24, 22, COLORS.terracotta)
      .setStrokeStyle(1.5, COLORS.espresso);
    const keyCapText = this.add
      .text(rowW / 2 - 16, y, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.textCream,
      })
      .setOrigin(0.5, 0.5);

    return { bg, accentBar, icon, label, keyCapBg, keyCapText };
  }

  private buildKitchenLayout(): void {
    // 3 Customer slots at the window (students stand BEHIND the wooden counter shelf)
    for (const slot of [0, 1, 2] as const) {
      const cx = SLOT_XS[slot];

      // Student standing behind the counter (depth 2 so wooden counter shelf at depth 5 tucks torso cleanly behind)
      const studentContainer = this.addKitchen(
        this.add.container(cx + STUDENT_OFFSET_X, STUDENT_BASE_Y).setDepth(2),
      );
      const studentSprite = this.add
        .image(0, 0, STUDENT_KEYS[slot])
        .setDisplaySize(102, 120);
      const faceGfx = this.add.graphics().setPosition(0, -12);
      studentContainer.add([studentSprite, faceGfx]);

      // Speech bubble next to the student
      const bubbleContainer = this.addKitchen(
        this.add.container(cx + BUBBLE_OFFSET_X, BUBBLE_Y).setDepth(8),
      );
      const bubbleShadow = this.add.rectangle(3, 4, BUBBLE_W, BUBBLE_H, COLORS.paperShadow, 0.8);
      const bubbleTail = this.add
        .triangle(-BUBBLE_W / 2 - 6, 12, 0, -9, -12, 2, 0, 12, COLORS.paper)
        .setStrokeStyle(2.5, COLORS.espresso);
      const bubbleBg = this.add
        .rectangle(0, 0, BUBBLE_W, BUBBLE_H, COLORS.paper)
        .setStrokeStyle(3, COLORS.espresso);

      // Single-item order layout (Stage 1)
      const singleIcon = this.add.image(-54, -4, 'canteen-chai').setDisplaySize(54, 54);
      const singleName = this.add
        .text(28, -15, '', {
          fontFamily: 'sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: 102 },
          color: COLORS.textInk,
        })
        .setOrigin(0.5, 0.5);
      const singleKeyBg = this.add
        .rectangle(28, 22, 42, 24, COLORS.terracotta)
        .setStrokeStyle(2, COLORS.espresso);
      const singleKeyText = this.add
        .text(28, 22, '', {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: COLORS.textCream,
        })
        .setOrigin(0.5, 0.5);
      const singleDoneCheck = this.add
        .text(-36, -24, '✓', {
          fontFamily: 'monospace',
          fontSize: '18px',
          fontStyle: 'bold',
          color: COLORS.textSage,
        })
        .setOrigin(0.5, 0.5)
        .setVisible(false);

      // Dual-item order layout (Stage 2)
      const dualRows: [BubbleOrderRowUI, BubbleOrderRowUI] = [
        this.buildBubbleOrderRow(-22),
        this.buildBubbleOrderRow(22),
      ];

      bubbleContainer.add([
        bubbleShadow,
        bubbleTail,
        bubbleBg,
        singleIcon,
        singleName,
        singleKeyBg,
        singleKeyText,
        singleDoneCheck,
        dualRows[0].bg,
        dualRows[0].accentBar,
        dualRows[0].icon,
        dualRows[0].label,
        dualRows[0].keyCapBg,
        dualRows[0].keyCapText,
        dualRows[1].bg,
        dualRows[1].accentBar,
        dualRows[1].icon,
        dualRows[1].label,
        dualRows[1].keyCapBg,
        dualRows[1].keyCapText,
      ]);

      // Horizontal patience bar directly beneath the speech bubble
      const barW = 140;
      const barX = cx + BUBBLE_OFFSET_X - 23;
      const barY = 230;
      const barTrack = this.addKitchen(
        this.add
          .rectangle(barX, barY, barW, 12, COLORS.wallSand)
          .setStrokeStyle(2, COLORS.espresso)
          .setDepth(8),
      );
      const barFill = this.addKitchen(
        this.add
          .rectangle(barX - barW / 2 + 1.5, barY, barW - 3, 8.5, COLORS.sage)
          .setOrigin(0, 0.5)
          .setDepth(9),
      );
      const timeText = this.addKitchen(
        this.add
          .text(cx + BUBBLE_OFFSET_X + BUBBLE_W / 2 - 2, barY, '', {
            fontFamily: 'monospace',
            fontSize: '14px',
            fontStyle: 'bold',
            color: COLORS.textInk,
          })
          .setOrigin(1, 0.5)
          .setDepth(9),
      );

      // Wooden counter tray area right in front of the student (290 x 48 px)
      const counterPlateHighlight = this.addKitchen(
        this.add
          .rectangle(cx, TRAY_Y, SLOT_W - 2, TRAY_H + 4, COLORS.amber, 0)
          .setStrokeStyle(3.5, COLORS.amber)
          .setVisible(false)
          .setDepth(10),
      );
      const counterPlate = this.addKitchen(
        this.add
          .rectangle(cx, TRAY_Y, SLOT_W - 8, TRAY_H - 4, 0x764c2d)
          .setStrokeStyle(2, COLORS.espresso)
          .setDepth(10),
      );

      const slotKeyBg = this.addKitchen(
        this.add
          .rectangle(cx - 122, TRAY_Y, 34, 30, COLORS.terracotta)
          .setStrokeStyle(2, COLORS.espresso)
          .setDepth(11),
      );
      const slotKeyText = this.addKitchen(
        this.add
          .text(cx - 122, TRAY_Y, `[${slot + 1}]`, {
            fontFamily: 'monospace',
            fontSize: '13px',
            fontStyle: 'bold',
            color: COLORS.textCream,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(12),
      );

      const trayGroup = this.addKitchen(this.add.container(cx + 2, TRAY_Y).setDepth(11));
      const trayBox = this.add
        .rectangle(0, 0, 198, 32, COLORS.paper)
        .setStrokeStyle(2, COLORS.espresso);
      const trayLabel = this.add
        .text(0, 0, 'EMPTY', {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5, 0.5);
      trayGroup.add([trayBox, trayLabel]);

      const activeBadge = this.addKitchen(
        this.add
          .text(cx + 123, TRAY_Y, '◄', {
            fontFamily: 'monospace',
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#f8d2a0',
          })
          .setOrigin(0.5, 0.5)
          .setVisible(false)
          .setDepth(12),
      );

      const emptyLabel = this.addKitchen(
        this.add
          .text(cx, 192, 'NEXT CUSTOMER\nCOMING...', {
            fontFamily: 'monospace',
            fontSize: '14px',
            fontStyle: 'bold',
            align: 'center',
            color: COLORS.textMuted,
          })
          .setOrigin(0.5, 0.5)
          .setVisible(false)
          .setDepth(8),
      );

      // Full-slot interactive hit zone (296 x 198 px, well above 48 px minimum!)
      const hitZone = this.addKitchen(
        this.add
          .rectangle(cx, 200, SLOT_W, 198, 0x000000, 0.001)
          .setInteractive({ useHandCursor: true })
          .setDepth(15),
      );
      hitZone.on('pointerdown', () => this.handleSelectTicket(slot));

      this.customerSlots.push({
        slot,
        cx,
        currentTicketId: null,
        currentStudentKey: STUDENT_KEYS[slot],
        currentExpression: null,
        slideOffsetY: 0,
        slideAlpha: 1,
        hitZone,
        studentContainer,
        studentSprite,
        faceGfx,
        bubbleContainer,
        bubbleShadow,
        bubbleBg,
        bubbleTail,
        singleRow: {
          icon: singleIcon,
          name: singleName,
          keyBg: singleKeyBg,
          keyText: singleKeyText,
          doneCheck: singleDoneCheck,
        },
        dualRows,
        barTrack,
        barFill,
        timeText,
        counterPlate,
        counterPlateHighlight,
        slotKeyBg,
        slotKeyText,
        activeBadge,
        trayGroup,
        trayBox,
        trayLabel,
        emptyLabel,
      });
    }

    // Wooden serving counter shelf drawn IN FRONT of students' lower bodies (depth 5)
    this.addKitchen(
      this.add
        .rectangle(WIDTH / 2, 275, WIDTH, 56, COLORS.woodWalnut)
        .setStrokeStyle(2, COLORS.espresso)
        .setDepth(5),
    );
    this.addKitchen(
      this.add
        .rectangle(WIDTH / 2, 249, WIDTH, 7, COLORS.woodCinnamon)
        .setStrokeStyle(1.5, COLORS.espresso)
        .setDepth(6),
    );

    // Steel & cinnamon wood pass-through rail strip (separating counter trays from stations)
    this.addKitchen(
      this.add
        .rectangle(WIDTH / 2, 314, WIDTH, 26, COLORS.woodCinnamon)
        .setStrokeStyle(2, COLORS.espresso)
        .setDepth(10),
    );
    this.addKitchen(
      this.add
        .rectangle(WIDTH / 2, 304, WIDTH, 5, COLORS.steel)
        .setStrokeStyle(1, COLORS.steelDark)
        .setDepth(11),
    );
    this.addKitchen(
      this.add
        .text(
          WIDTH / 2,
          316,
          'CANTEEN COUNTER  •  [1][2][3] CUSTOMER  •  [Q][W][E][R][A][S][D] PREP  •  [SPACE] SERVE',
          {
            fontFamily: 'monospace',
            fontSize: '12px',
            fontStyle: 'bold',
            color: COLORS.textCream,
          },
        )
        .setOrigin(0.5, 0.5)
        .setDepth(12),
    );

    // Compact 2-row grid: 7 stations + SERVE (each 216 x 90 px)
    const buttons = {} as Record<ItemType, StationButtonUI>;
    for (const { item, col, row } of STATION_GRID_ITEMS) {
      const x = COL_XS[col];
      const y = ROW_YS[row];

      const shadow = this.addKitchen(
        this.add.rectangle(x + 3, y + 4, BTN_W, BTN_H, COLORS.espresso, 0.3),
      );
      const glowRing = this.addKitchen(
        this.add
          .rectangle(x, y, BTN_W + 8, BTN_H + 8, COLORS.amber, 0)
          .setStrokeStyle(4, COLORS.amber)
          .setVisible(false),
      );

      const bg = this.addKitchen(
        this.add
          .rectangle(x, y, BTN_W, BTN_H, COLORS.paper)
          .setStrokeStyle(3, COLORS.espresso)
          .setInteractive({ useHandCursor: true }),
      );

      bg.on('pointerdown', () => this.handleUseStation(item));

      const coaster = this.addKitchen(
        this.add
          .circle(x - 74, y + 2, 26, COLORS.wallSand)
          .setStrokeStyle(2, 0xcab293),
      );
      const icon = this.addKitchen(
        this.add.image(x - 74, y + 2, `canteen-${item}`).setDisplaySize(46, 46),
      );

      const keyBadge = this.addKitchen(
        this.add
          .rectangle(x - 28, y - 27, 30, 20, COLORS.terracotta)
          .setStrokeStyle(1.5, COLORS.espresso),
      );
      const keyLabel = this.addKitchen(
        this.add
          .text(x - 28, y - 27, ITEM_SHORT_KEYS[item], {
            fontFamily: 'monospace',
            fontSize: '13px',
            fontStyle: 'bold',
            color: COLORS.textCream,
          })
          .setOrigin(0.5, 0.5),
      );

      const durSec = STATION_DURATION_MS[item] / 1000;
      const durText = durSec === 0 ? 'INSTANT' : `${durSec}s`;
      const durLabel = this.addKitchen(
        this.add
          .text(x + BTN_W / 2 - 12, y - 27, durText, {
            fontFamily: 'monospace',
            fontSize: '12px',
            fontStyle: 'bold',
            color: COLORS.textMuted,
          })
          .setOrigin(1, 0.5),
      );

      const titleLabel = this.addKitchen(
        this.add
          .text(x + 28, y - 4, ITEM_LABELS[item].toUpperCase(), {
            fontFamily: 'sans-serif',
            fontSize: item === 'bread_pakora' || item === 'cold_coffee' ? '14px' : '16px',
            fontStyle: 'bold',
            color: COLORS.textInk,
          })
          .setOrigin(0.5, 0.5),
      );

      const barW = 132;
      const barTrack = this.addKitchen(
        this.add
          .rectangle(x + 28, y + 16, barW, 8, COLORS.wallSand)
          .setStrokeStyle(1.5, COLORS.espresso),
      );
      const barFill = this.addKitchen(
        this.add
          .rectangle(x + 28 - barW / 2 + 1, y + 16, barW - 2, 6, COLORS.amber)
          .setOrigin(0, 0.5),
      );

      const statusLabel = this.addKitchen(
        this.add
          .text(x + 28, y + 32, '', {
            fontFamily: 'monospace',
            fontSize: '11px',
            fontStyle: 'bold',
            color: COLORS.textMuted,
          })
          .setOrigin(0.5, 0.5),
      );

      buttons[item] = {
        x,
        y,
        shadow,
        glowRing,
        bg,
        coaster,
        icon,
        keyBadge,
        keyLabel,
        durLabel,
        titleLabel,
        statusLabel,
        barTrack,
        barFill,
      };
    }
    this.stationButtons = buttons;

    // Serve button (row 2, col 3 -> 216 x 90 px)
    this.serveShadow = this.addKitchen(
      this.add.rectangle(this.serveX + 3, this.serveY + 4, BTN_W, BTN_H, COLORS.espresso, 0.3),
    );
    this.serveGlow = this.addKitchen(
      this.add
        .rectangle(this.serveX, this.serveY, BTN_W + 8, BTN_H + 8, COLORS.chutney, 0)
        .setStrokeStyle(4, COLORS.chutney)
        .setVisible(false),
    );

    this.serveBg = this.addKitchen(
      this.add
        .rectangle(this.serveX, this.serveY, BTN_W, BTN_H, COLORS.wallSand)
        .setStrokeStyle(3, COLORS.espresso)
        .setInteractive({ useHandCursor: true }),
    );

    this.serveBg.on('pointerdown', () => this.handleServe());

    this.serveKeyText = this.addKitchen(
      this.add
        .text(this.serveX, this.serveY - 26, '[SPACE]', {
          fontFamily: 'monospace',
          fontSize: '14px',
          fontStyle: 'bold',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5, 0.5),
    );

    this.serveTitleText = this.addKitchen(
      this.add
        .text(this.serveX, this.serveY, 'SERVE', {
          fontFamily: 'sans-serif',
          fontSize: '22px',
          fontStyle: 'bold',
          color: COLORS.textInk,
        })
        .setOrigin(0.5, 0.5),
    );

    this.serveStatusText = this.addKitchen(
      this.add
        .text(this.serveX, this.serveY + 28, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5, 0.5),
    );
  }

  private buildBossLayout(): void {
    // Full-arena tap catcher inside the boss group (only interactive during Stage 3)
    this.bossTapZone = this.addBoss(
      this.add
        .rectangle(WIDTH / 2, 320, WIDTH, 440, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true }),
    );
    this.bossTapZone.on('pointerdown', () => {
      if (this.state.stage === 3) this.handleServe();
    });

    // Left paper card: The Last Samosa centerpiece + Player Grabs progress
    this.addBoss(
      this.add.rectangle(264, 210, 404, 184, COLORS.paperShadow, 0.85),
    );
    this.addBoss(
      this.add
        .rectangle(260, 205, 404, 184, COLORS.paper)
        .setStrokeStyle(3, COLORS.espresso),
    );

    this.bossSamosaHalo = this.addBoss(
      this.add
        .circle(158, 204, 62, COLORS.wallSand, 0.9)
        .setStrokeStyle(3, COLORS.amber),
    );
    this.bossSamosaImg = this.addBoss(
      this.add.image(158, 200, 'canteen-samosa').setDisplaySize(116, 116),
    );

    this.addBoss(
      this.add
        .text(340, 146, 'THE LAST SAMOSA', {
          fontFamily: 'monospace',
          fontSize: '17px',
          fontStyle: 'bold',
          color: COLORS.textAmber,
        })
        .setOrigin(0.5, 0.5),
    );

    this.bossGrabProgressText = this.addBoss(
      this.add
        .text(340, 179, `GRABS: 0/${BOSS_GRABS_REQUIRED}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          fontStyle: 'bold',
          color: COLORS.textInk,
        })
        .setOrigin(0.5, 0.5),
    );

    for (let i = 0; i < BOSS_GRABS_REQUIRED; i += 1) {
      const pip = this.addBoss(
        this.add.circle(260 + i * 40, 224, 14, COLORS.wallSand).setStrokeStyle(2.5, COLORS.espresso),
      );
      this.bossGrabPips.push(pip);
    }

    this.addBoss(
      this.add
        .text(340, 266, `GET ${BOSS_GRABS_REQUIRED} BEFORE CROWD WINS`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5, 0.5),
    );

    // Right paper card: Crowd Meter (0..100%)
    this.addBoss(
      this.add.rectangle(704, 210, 404, 184, COLORS.paperShadow, 0.85),
    );
    this.addBoss(
      this.add
        .rectangle(700, 205, 404, 184, COLORS.paper)
        .setStrokeStyle(3, COLORS.espresso),
    );

    this.addBoss(
      this.add
        .text(700, 142, 'CROWD REACHING SAMOSA', {
          fontFamily: 'monospace',
          fontSize: '16px',
          fontStyle: 'bold',
          color: COLORS.textBrick,
        })
        .setOrigin(0.5, 0.5),
    );

    this.bossCrowdPctText = this.addBoss(
      this.add
        .text(700, 178, '0%', {
          fontFamily: 'monospace',
          fontSize: '30px',
          fontStyle: 'bold',
          color: COLORS.textInk,
        })
        .setOrigin(0.5, 0.5),
    );

    this.addBoss(
      this.add
        .rectangle(700, 221, CROWD_BAR_W, CROWD_BAR_H, COLORS.wallSand)
        .setStrokeStyle(2.5, COLORS.espresso),
    );

    this.bossCrowdBarFill = this.addBoss(
      this.add
        .rectangle(700 - CROWD_BAR_W / 2 + 2, 221, 2, CROWD_BAR_H - 6, COLORS.amber)
        .setOrigin(0, 0.5),
    );

    for (let i = 0; i < BOSS_GRABS_REQUIRED; i += 1) {
      const dot = this.addBoss(
        this.add.circle(600 + i * 50, 256, 9, COLORS.wallSand).setStrokeStyle(2, COLORS.espresso),
      );
      this.bossCrowdDots.push(dot);
    }

    this.bossCrowdStatusText = this.addBoss(
      this.add
        .text(700, 279, 'HUNGRY MOB APPROACHING', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5, 0.5),
    );

    // Wooden rail tug-of-war bar (800 x 54 px)
    this.addBoss(
      this.add.rectangle(
        WIDTH / 2 + 3,
        BOSS_BAR_Y + 5,
        BOSS_BAR_W + 24,
        BOSS_BAR_H + 18,
        COLORS.espresso,
        0.28,
      ),
    );
    this.addBoss(
      this.add
        .rectangle(WIDTH / 2, BOSS_BAR_Y, BOSS_BAR_W + 24, BOSS_BAR_H + 18, COLORS.woodCinnamon)
        .setStrokeStyle(3, COLORS.espresso),
    );
    this.addBoss(this.add.circle(BOSS_BAR_X - 4, BOSS_BAR_Y - 22, 3, 0xd4a36a));
    this.addBoss(this.add.circle(BOSS_BAR_X - 4, BOSS_BAR_Y + 22, 3, 0xd4a36a));
    this.addBoss(this.add.circle(BOSS_BAR_X + BOSS_BAR_W + 4, BOSS_BAR_Y - 22, 3, 0xd4a36a));
    this.addBoss(this.add.circle(BOSS_BAR_X + BOSS_BAR_W + 4, BOSS_BAR_Y + 22, 3, 0xd4a36a));

    this.addBoss(
      this.add
        .rectangle(WIDTH / 2, BOSS_BAR_Y, BOSS_BAR_W, BOSS_BAR_H, COLORS.wallSand)
        .setStrokeStyle(2.5, COLORS.espresso),
    );

    // Simple illustrated crowd hands reaching inward from the right side
    this.bossHandsContainer = this.addBoss(this.add.container(WIDTH - 12, BOSS_BAR_Y));
    const handsGfx = this.add.graphics();
    const handOffsets = [
      { y: -22, scale: 0.92, skin: 0xd9a074, cuff: COLORS.brick },
      { y: 0, scale: 1.0, skin: 0xc4855a, cuff: COLORS.terracotta },
      { y: 22, scale: 0.92, skin: 0xe2b188, cuff: COLORS.woodWalnut },
    ];
    for (const h of handOffsets) {
      const s = h.scale;
      const oy = h.y;
      handsGfx.fillStyle(h.cuff, 1);
      handsGfx.lineStyle(2.2, COLORS.espresso, 1);
      handsGfx.fillRect(10 * s, oy - 8 * s, 44 * s, 16 * s);
      handsGfx.strokeRect(10 * s, oy - 8 * s, 44 * s, 16 * s);
      handsGfx.fillStyle(h.skin, 1);
      handsGfx.fillRoundedRect(-12 * s, oy - 9 * s, 24 * s, 18 * s, 6 * s);
      handsGfx.strokeRoundedRect(-12 * s, oy - 9 * s, 24 * s, 18 * s, 6 * s);
      handsGfx.fillRoundedRect(-24 * s, oy - 7 * s, 14 * s, 5 * s, 2.5 * s);
      handsGfx.strokeRoundedRect(-24 * s, oy - 7 * s, 14 * s, 5 * s, 2.5 * s);
      handsGfx.fillRoundedRect(-26 * s, oy - 1 * s, 16 * s, 5 * s, 2.5 * s);
      handsGfx.strokeRoundedRect(-26 * s, oy - 1 * s, 16 * s, 5 * s, 2.5 * s);
      handsGfx.fillRoundedRect(-23 * s, oy + 5 * s, 13 * s, 5 * s, 2.5 * s);
      handsGfx.strokeRoundedRect(-23 * s, oy + 5 * s, 13 * s, 5 * s, 2.5 * s);
    }
    this.bossHandsContainer.add(handsGfx);

    this.bossZoneRect = this.addBoss(
      this.add
        .rectangle(WIDTH / 2, BOSS_BAR_Y, 160, BOSS_BAR_H - 8, COLORS.chutney)
        .setStrokeStyle(3, COLORS.sage),
    );

    this.bossZoneLabel = this.addBoss(
      this.add
        .text(WIDTH / 2, BOSS_BAR_Y, 'ZONE', {
          fontFamily: 'monospace',
          fontSize: '14px',
          fontStyle: 'bold',
          color: COLORS.textCream,
        })
        .setOrigin(0.5, 0.5),
    );

    this.bossMarker = this.addBoss(
      this.add
        .rectangle(BOSS_BAR_X, BOSS_BAR_Y, 18, BOSS_BAR_H + 16, COLORS.espresso)
        .setStrokeStyle(2.5, COLORS.paper),
    );
    this.bossMarkerStripe = this.addBoss(
      this.add.rectangle(BOSS_BAR_X, BOSS_BAR_Y, 4, BOSS_BAR_H + 2, COLORS.paper),
    );

    this.bossMarkerPtr = this.addBoss(
      this.add
        .triangle(
          BOSS_BAR_X,
          BOSS_BAR_Y - BOSS_BAR_H / 2 - 14,
          0,
          14,
          -10,
          0,
          10,
          0,
          COLORS.terracotta,
        )
        .setStrokeStyle(2, COLORS.espresso),
    );

    this.bossRoundText = this.addBoss(
      this.add
        .text(WIDTH / 2, BOSS_BAR_Y + 49, 'ROUND 1/5  •  HIT THE GREEN ZONE', {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: COLORS.textCream,
        })
        .setOrigin(0.5, 0.5),
    );

    this.addBoss(
      this.add.rectangle(WIDTH / 2 + 3, 473, 520, 84, COLORS.espresso, 0.32),
    );
    this.bossGrabGlow = this.addBoss(
      this.add
        .rectangle(WIDTH / 2, 469, 520 + 12, 84 + 12, COLORS.chutney, 0)
        .setStrokeStyle(5, COLORS.chutney)
        .setVisible(false),
    );

    this.bossGrabBg = this.addBoss(
      this.add
        .rectangle(WIDTH / 2, 469, 520, 84, COLORS.terracotta)
        .setStrokeStyle(4, COLORS.espresso)
        .setInteractive({ useHandCursor: true }),
    );

    this.bossGrabBg.on('pointerdown', () => {
      if (this.state.stage === 3) this.handleServe();
    });

    this.bossGrabTitle = this.addBoss(
      this.add
        .text(WIDTH / 2, 456, 'GRAB SAMOSA!', {
          fontFamily: 'sans-serif',
          fontSize: '29px',
          fontStyle: 'bold',
          color: COLORS.textCream,
        })
        .setOrigin(0.5, 0.5),
    );

    this.bossGrabSub = this.addBoss(
      this.add
        .text(WIDTH / 2, 491, '[SPACE]  •  OR TAP ANYWHERE', {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f5e6d3',
        })
        .setOrigin(0.5, 0.5),
    );

    this.setGroupVisible(this.bossObjects, false);
  }

  private setGroupVisible(objs: Phaser.GameObjects.GameObject[], visible: boolean): void {
    for (const obj of objs) {
      if ('setVisible' in obj && typeof obj.setVisible === 'function') {
        obj.setVisible(visible);
      }
    }
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;

    const bind = (code: string, fn: () => void) => {
      const key = keyboard.addKey(code);
      key.on('down', (_k: Phaser.Input.Keyboard.Key, event?: KeyboardEvent) => {
        if (event?.shiftKey) return;
        fn();
      });
      this.keys.push(key);
    };

    bind('ONE', () => this.handleSelectTicket(0));
    bind('TWO', () => this.handleSelectTicket(1));
    bind('THREE', () => this.handleSelectTicket(2));
    bind('Q', () => this.handleUseStation('chai'));
    bind('W', () => this.handleUseStation('momos'));
    bind('E', () => this.handleUseStation('biscuit'));
    bind('R', () => this.handleUseStation('maggi'));
    bind('A', () => this.handleUseStation('cold_coffee'));
    bind('S', () => this.handleUseStation('patties'));
    bind('D', () => this.handleUseStation('bread_pakora'));
    bind('SPACE', () => this.handleServe());
  }

  private handleSelectTicket(slot: 0 | 1 | 2): void {
    if (this.finished || this.state.stage === 3) return;
    selectTicket(this.state, slot);
    this.render();
  }

  private bounceTray(slot: 0 | 1 | 2): void {
    const ui = this.customerSlots[slot];
    if (!ui) return;
    this.tweens.killTweensOf(ui.trayGroup);
    this.tweens.add({
      targets: ui.trayGroup,
      scaleX: { from: 1.1, to: 1 },
      scaleY: { from: 1.18, to: 1 },
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  private spawnStudentReaction(slot: 0 | 1 | 2, studentKey: string, expression: 'cheer' | 'sad'): void {
    const x = SLOT_XS[slot] + STUDENT_OFFSET_X;
    const container = this.add.container(x, STUDENT_BASE_Y).setDepth(3);
    const sprite = this.add.image(0, 0, studentKey).setDisplaySize(102, 120);
    const face = this.add.graphics().setPosition(0, -12);
    this.drawExpression(face, expression);
    container.add([sprite, face]);

    this.activeReactions.add(container);
    this.tweens.add({
      targets: container,
      x: expression === 'cheer' ? x - 18 : x - 28,
      y: expression === 'cheer' ? STUDENT_BASE_Y - 18 : STUDENT_BASE_Y + 14,
      alpha: 0,
      duration: expression === 'cheer' ? 520 : 620,
      ease: expression === 'cheer' ? 'Back.easeOut' : 'Sine.easeIn',
      onComplete: () => {
        this.activeReactions.delete(container);
        container.destroy();
      },
    });
  }

  private handleUseStation(item: ItemType): void {
    if (this.finished || this.state.stage === 3) return;
    const slot = this.state.selectedTicketSlot;
    const prevTrayLen = slot !== null ? (this.state.tickets[slot]?.tray.length ?? 0) : 0;

    useStation(this.state, item);

    if (slot !== null) {
      const nextTrayLen = this.state.tickets[slot]?.tray.length ?? 0;
      if (nextTrayLen > prevTrayLen) {
        this.bounceTray(slot);
      }
    }
    this.render();
  }

  private handleServe(): void {
    if (this.finished) return;

    const beforeStage = this.state.stage;
    const beforeServed = this.state.stageServed;
    const beforeWrong = this.state.wrongTrays;
    const beforeGrabs = this.state.boss.playerGrabs;
    const beforeMissed = this.state.missedGrabs;
    const slot = this.state.selectedTicketSlot;
    const prevStudentKey =
      slot !== null ? (this.customerSlots[slot]?.currentStudentKey ?? STUDENT_KEYS[0]) : STUDENT_KEYS[0];

    serveOrGrab(this.state);

    if (beforeStage === 3) {
      if (this.state.boss.playerGrabs > beforeGrabs) {
        this.spawnFloatingFeedback(
          WIDTH / 2,
          BOSS_BAR_Y - 56,
          `NICE GRAB! (${this.state.boss.playerGrabs}/${this.state.boss.grabsRequired})`,
          COLORS.textCream,
          '#4f7a4c',
        );
        this.tweens.killTweensOf(this.bossSamosaImg);
        this.tweens.add({
          targets: this.bossSamosaImg,
          scale: { from: 1.18, to: 1 },
          duration: 280,
          ease: 'Back.easeOut',
        });
      } else if (this.state.missedGrabs > beforeMissed) {
        this.spawnFloatingFeedback(
          WIDTH / 2,
          BOSS_BAR_Y - 56,
          'MISSED! -50',
          COLORS.textCream,
          '#b84336',
        );
        this.cameras.main.shake(120, 0.004);
      }
    } else if (slot !== null) {
      const cx = SLOT_XS[slot];
      if (this.state.stageServed > beforeServed || this.state.stage !== beforeStage) {
        this.spawnStudentReaction(slot, prevStudentKey, 'cheer');
        this.spawnFloatingFeedback(cx, 122, '+SERVED!', COLORS.textCream, '#4f7a4c');
      } else if (this.state.wrongTrays > beforeWrong) {
        this.spawnFloatingFeedback(cx, 122, 'WRONG TRAY -75', COLORS.textCream, '#b84336');
        this.bounceTray(slot);
      }
    }

    this.handleStageTransition(beforeStage);
    this.checkFinished();
    this.render();
  }

  private handleStageTransition(beforeStage: 1 | 2 | 3): void {
    if (this.state.status !== 'playing' || this.state.stage === beforeStage) return;
    this.stageStarted(this.state.stage);

    for (const item of ITEM_TYPES) {
      this.readyFlashMs[item] = 0;
    }

    if (this.state.stage === 2) {
      this.spawnFloatingFeedback(
        WIDTH / 2,
        HEIGHT / 2 - 36,
        'STAGE 2: DOUBLE ORDERS!',
        COLORS.textCream,
        '#6b4226',
      );
    } else if (this.state.stage === 3) {
      this.spawnFloatingFeedback(
        WIDTH / 2,
        HEIGHT / 2 - 36,
        'STAGE 3: THE LAST SAMOSA!',
        COLORS.textCream,
        '#b84336',
      );
    }
  }

  private spawnSteamPuff(item: ItemType): void {
    const btn = this.stationButtons[item];
    const startX = btn.x - 74 + (Math.random() - 0.5) * 14;
    const startY = btn.y - 16;
    const puff = this.add
      .circle(startX, startY, 5 + Math.random() * 3, COLORS.paper, 0.72)
      .setDepth(20);

    this.activeSteam.add(puff);
    this.tweens.add({
      targets: puff,
      x: startX + (Math.random() - 0.5) * 16,
      y: startY - 30 - Math.random() * 12,
      scale: 1.8,
      alpha: 0,
      duration: 900,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.activeSteam.delete(puff);
        puff.destroy();
      },
    });
  }

  private onTick(): void {
    if (this.finished) return;
    this.pulseTimeMs += TICK_MS;

    for (const item of ITEM_TYPES) {
      if (this.readyFlashMs[item] > 0) {
        this.readyFlashMs[item] = Math.max(0, this.readyFlashMs[item] - TICK_MS);
      }
      if (this.steamCooldownMs[item] > 0) {
        this.steamCooldownMs[item] = Math.max(0, this.steamCooldownMs[item] - TICK_MS);
      }
    }

    const beforeStage = this.state.stage;
    const beforeStatus: Record<ItemType, 'idle' | 'brewing' | 'ready'> = {
      chai: this.state.stations.chai.status,
      momos: this.state.stations.momos.status,
      biscuit: this.state.stations.biscuit.status,
      maggi: this.state.stations.maggi.status,
      cold_coffee: this.state.stations.cold_coffee.status,
      patties: this.state.stations.patties.status,
      bread_pakora: this.state.stations.bread_pakora.status,
    };
    const beforeTicketIds = this.state.tickets.map((t) => t?.id ?? null);
    const beforeStudentKeys = this.customerSlots.map((c) => c.currentStudentKey);
    const beforeExpired = this.state.expiredTickets;

    stepGame(this.state, TICK_MS);

    if (beforeStage !== 3 && this.state.stage !== 3) {
      for (const item of ITEM_TYPES) {
        if (
          STEAM_ITEMS.has(item) &&
          this.state.stations[item].status === 'brewing' &&
          this.steamCooldownMs[item] <= 0
        ) {
          this.steamCooldownMs[item] = 300;
          this.spawnSteamPuff(item);
        }
        if (beforeStatus[item] === 'brewing' && this.state.stations[item].status === 'ready') {
          this.readyFlashMs[item] = READY_FLASH_MS;
          const btn = this.stationButtons[item];
          this.spawnFloatingFeedback(btn.x, btn.y - 44, 'READY!', COLORS.textCream, '#4f7a4c');
        }
      }

      if (this.state.expiredTickets > beforeExpired) {
        for (const slot of [0, 1, 2] as const) {
          const prevId = beforeTicketIds[slot] ?? null;
          const currId = this.state.tickets[slot]?.id ?? null;
          if (prevId !== null && currId !== prevId) {
            const departingKey = beforeStudentKeys[slot] ?? STUDENT_KEYS[slot];
            this.spawnStudentReaction(slot, departingKey, 'sad');
            this.spawnFloatingFeedback(
              SLOT_XS[slot],
              130,
              'EXPIRED -150',
              COLORS.textCream,
              '#b84336',
            );
          }
        }
      }
    }

    this.handleStageTransition(beforeStage);
    this.checkFinished();
    this.render();
  }

  private spawnFloatingFeedback(
    x: number,
    y: number,
    text: string,
    color: string,
    backgroundColor: string,
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '17px',
        fontStyle: 'bold',
        color,
        backgroundColor,
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(50);

    this.activeFloats.add(label);
    this.tweens.add({
      targets: label,
      y: y - 48,
      alpha: 0,
      duration: 1200,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.activeFloats.delete(label);
        label.destroy();
      },
    });
  }

  private computeNextStepBanner(): { text: string; tone: FeedbackTone } {
    const s = this.state;

    if (s.stage === 3) {
      const inZone =
        s.boss.markerPos >= s.boss.zoneStart && s.boss.markerPos <= s.boss.zoneEnd;
      if (inZone) {
        return {
          text: `NOW! GRABS: ${s.boss.playerGrabs}/${s.boss.grabsRequired} — Press [SPACE] or tap GRAB inside the GREEN ZONE!`,
          tone: 'good',
        };
      }
      return {
        text: `LAST SAMOSA! GRABS: ${s.boss.playerGrabs}/${s.boss.grabsRequired} — Press [SPACE] or tap GRAB in the GREEN ZONE!`,
        tone: 'info',
      };
    }

    const selected = s.selectedTicketSlot !== null ? (s.tickets[s.selectedTicketSlot] ?? null) : null;

    if (!selected) {
      return { text: 'NEXT: Pick a customer — press [1], [2], or [3]', tone: 'info' };
    }

    const num = selected.slot + 1;
    if (ordersMatch(selected.order, selected.tray)) {
      return {
        text: `NEXT: Tray matches! Press [SPACE] or tap SERVE NOW! for Customer #${num}`,
        tone: 'good',
      };
    }

    if (hasWrongTrayItem(selected.order, selected.tray)) {
      return {
        text: `NEXT: Wrong item for Customer #${num}! Press [SPACE] to clear tray (-75)`,
        tone: 'bad',
      };
    }

    const missing = getMissingOrderItems(selected.order, selected.tray);
    const readyItem = missing.find((m) => s.stations[m].status === 'ready');
    if (readyItem) {
      return {
        text: `NEXT: READY! Press [${ITEM_SHORT_KEYS[readyItem]}] ${ITEM_LABELS[readyItem].toUpperCase()} for Customer #${num}`,
        tone: 'good',
      };
    }

    const instantItem = missing.find((m) => s.stations[m].durationMs === 0);
    if (instantItem) {
      return {
        text: `NEXT: Press [${ITEM_SHORT_KEYS[instantItem]}] ${ITEM_LABELS[instantItem].toUpperCase()} (INSTANT) for Customer #${num}`,
        tone: 'info',
      };
    }

    const idleItem = missing.find((m) => s.stations[m].status === 'idle');
    if (idleItem) {
      return {
        text: `NEXT: Press [${ITEM_SHORT_KEYS[idleItem]}] ${ITEM_LABELS[idleItem].toUpperCase()} to start cooking for Customer #${num}`,
        tone: 'info',
      };
    }

    const brewingItem = missing[0];
    if (brewingItem) {
      const st = s.stations[brewingItem];
      const rem = Math.max(0.1, (st.durationMs - st.elapsedMs) / 1000).toFixed(1);
      return {
        text: `NEXT: ${ITEM_LABELS[brewingItem].toUpperCase()} cooking (${rem}s)... Wait or tap another customer`,
        tone: 'info',
      };
    }

    return { text: s.lastFeedback?.text ?? 'Pick a customer (1-3) to serve.', tone: 'info' };
  }

  private checkFinished(): void {
    if (this.finished || this.state.status === 'playing' || !this.state.result) return;
    this.finished = true;
    this.tickEvent?.remove();

    const result: MissionResult = {
      outcome: this.state.result.outcome,
      score: this.state.result.score,
      titleId: this.state.result.titleId,
      reason: this.state.result.reason,
    };
    this.finish(result);
  }

  private render(): void {
    const s = this.state;
    const pulse = (Math.sin(this.pulseTimeMs / 160) + 1) / 2;
    const fastFlash = Math.floor(this.pulseTimeMs / 180) % 2 === 0;
    const isBoss = s.stage === 3;

    if (isBoss) {
      this.hudStageText.setText(
        `STAGE 3/3 (BOSS)  |  GRABS: ${s.boss.playerGrabs}/${s.boss.grabsRequired}`,
      );
      this.hudScoreText.setText(`SCORE: ${s.score}`);
    } else {
      this.hudStageText.setText(`STAGE ${s.stage}/3  |  SERVED: ${s.stageServed}/${s.stageTarget}`);
      this.hudScoreText.setText(`SCORE: ${s.score}  |  EXPIRED: ${s.expiredTickets}/3`);
    }

    const secLeft = Math.ceil(s.stageTimeLeftMs / 1000);
    const urgent = secLeft <= 10;
    this.hudTimerText.setText(urgent ? `! TIME: ${secLeft}s !` : `TIME: ${secLeft}s`);
    this.hudTimerText.setColor(urgent ? '#ffd1c9' : COLORS.textCream);

    const banner = this.computeNextStepBanner();
    this.feedbackText.setText(banner.text);
    if (banner.tone === 'good') {
      this.feedbackBg.setFillStyle(0xedf5ea).setStrokeStyle(3, COLORS.sage);
      this.feedbackAccent.setFillStyle(COLORS.sage);
      this.feedbackText.setColor(COLORS.textSage);
    } else if (banner.tone === 'bad') {
      this.feedbackBg.setFillStyle(0xfae9e6).setStrokeStyle(3, COLORS.brick);
      this.feedbackAccent.setFillStyle(COLORS.brick);
      this.feedbackText.setColor(COLORS.textBrick);
    } else {
      this.feedbackBg.setFillStyle(COLORS.paper).setStrokeStyle(3, COLORS.espresso);
      this.feedbackAccent.setFillStyle(COLORS.amber);
      this.feedbackText.setColor(COLORS.textInk);
    }

    if (isBoss) {
      this.setGroupVisible(this.kitchenObjects, false);
      this.setGroupVisible(this.bossObjects, true);
      this.renderBoss(pulse);
    } else {
      this.setGroupVisible(this.bossObjects, false);
      this.setGroupVisible(this.kitchenObjects, true);
      this.renderKitchen(pulse, fastFlash);
    }
  }

  private renderKitchen(pulse: number, fastFlash: boolean): void {
    const s = this.state;

    const selectedTicket =
      s.selectedTicketSlot !== null ? (s.tickets[s.selectedTicketSlot] ?? null) : null;
    const neededSet = new Set<ItemType>(
      selectedTicket && !hasWrongTrayItem(selectedTicket.order, selectedTicket.tray)
        ? getMissingOrderItems(selectedTicket.order, selectedTicket.tray)
        : [],
    );

    // 3 Student customers, speech bubbles, patience bars, and counter trays
    for (let slot = 0; slot < 3; slot += 1) {
      const ui = this.customerSlots[slot];
      if (!ui) continue;
      const ticket = s.tickets[slot] ?? null;
      const selected = s.selectedTicketSlot === slot;
      this.renderCustomerSlot(ui, ticket, selected, pulse);
    }

    // Bottom 7 stations
    const barW = 132;
    for (const item of ITEM_TYPES) {
      const ui = this.stationButtons[item];
      const st = s.stations[item];
      const needed = neededSet.has(item);
      const flashingReady = this.readyFlashMs[item] > 0;

      if (st.durationMs === 0) {
        ui.bg
          .setFillStyle(needed ? COLORS.stationInstantBg : COLORS.paper)
          .setStrokeStyle(needed ? 4 : 3, needed ? COLORS.amber : COLORS.espresso);
        ui.coaster.setFillStyle(needed ? 0xf2dfc0 : COLORS.wallSand);
        ui.titleLabel.setColor(COLORS.textInk);
        ui.durLabel.setColor(COLORS.textMuted);
        ui.keyBadge.setFillStyle(needed ? COLORS.terracotta : COLORS.woodWalnut);
        ui.barTrack.setVisible(false);
        ui.barFill.setVisible(false);
        ui.statusLabel
          .setText(needed ? '★ ADD NOW' : 'INSTANT ADD')
          .setColor(needed ? COLORS.textAmber : COLORS.textMuted);
        ui.glowRing
          .setVisible(needed)
          .setStrokeStyle(3.5, COLORS.amber, 0.4 + pulse * 0.5)
          .setScale(1 + pulse * 0.018);
        ui.bg.setScale(needed ? 1 + pulse * 0.01 : 1);
      } else if (st.status === 'idle') {
        ui.bg
          .setFillStyle(needed ? COLORS.stationInstantBg : COLORS.paper)
          .setStrokeStyle(needed ? 4 : 3, needed ? COLORS.amber : COLORS.espresso);
        ui.coaster.setFillStyle(needed ? 0xf2dfc0 : COLORS.wallSand);
        ui.titleLabel.setColor(COLORS.textInk);
        ui.durLabel.setColor(COLORS.textMuted);
        ui.keyBadge.setFillStyle(needed ? COLORS.terracotta : COLORS.woodWalnut);
        ui.barTrack.setVisible(true);
        ui.barFill.setVisible(false);
        ui.statusLabel
          .setText(needed ? '★ TAP TO COOK' : 'TAP TO COOK')
          .setColor(needed ? COLORS.textAmber : COLORS.textMuted);
        ui.glowRing
          .setVisible(needed)
          .setStrokeStyle(3.5, COLORS.amber, 0.4 + pulse * 0.5)
          .setScale(1 + pulse * 0.018);
        ui.bg.setScale(needed ? 1 + pulse * 0.01 : 1);
      } else if (st.status === 'brewing') {
        const ratio = Math.max(0, Math.min(1, st.elapsedMs / st.durationMs));
        const rem = Math.max(0.1, (st.durationMs - st.elapsedMs) / 1000).toFixed(1);
        ui.bg.setFillStyle(COLORS.stationBrewBg).setStrokeStyle(4, COLORS.amber);
        ui.coaster.setFillStyle(0xebd2ae);
        ui.titleLabel.setColor(COLORS.textInk);
        ui.durLabel.setColor(COLORS.textAmber);
        ui.keyBadge.setFillStyle(COLORS.amber);
        ui.barTrack.setVisible(true);
        ui.barFill
          .setVisible(ratio > 0)
          .setDisplaySize(Math.max(2, (barW - 2) * ratio), 6)
          .setFillStyle(COLORS.amber);
        ui.statusLabel.setText(`COOKING ${rem}s`).setColor(COLORS.textAmber);
        ui.glowRing
          .setVisible(needed)
          .setStrokeStyle(3, COLORS.amber, 0.25 + pulse * 0.3)
          .setScale(1);
        ui.bg.setScale(1);
      } else {
        const flashOn = flashingReady && fastFlash;
        ui.bg
          .setFillStyle(flashOn ? COLORS.stationReadyFlashBg : COLORS.stationReadyBg)
          .setStrokeStyle(4, flashOn ? COLORS.paper : COLORS.espresso);
        ui.coaster.setFillStyle(COLORS.paper);
        ui.titleLabel.setColor(COLORS.textCream);
        ui.durLabel.setColor('#e4f0e0');
        ui.keyBadge.setFillStyle(COLORS.espresso);
        ui.barTrack.setVisible(true);
        ui.barFill.setVisible(true).setDisplaySize(barW - 2, 6).setFillStyle(COLORS.paper);
        ui.statusLabel
          .setText(flashingReady ? '★ READY! ★' : 'READY! TAP')
          .setColor(COLORS.textCream);
        ui.glowRing
          .setVisible(true)
          .setStrokeStyle(4, flashOn ? COLORS.paper : COLORS.chutney, 0.55 + pulse * 0.45)
          .setScale(1 + pulse * 0.02);
        ui.bg.setScale(1 + pulse * 0.015);
      }
    }

    // [SPACE] SERVE button flips to muted sage green (#4F7A4C) with gentle pulse when ready
    const readyToServe =
      selectedTicket !== null && ordersMatch(selectedTicket.order, selectedTicket.tray);
    const wrongTray =
      selectedTicket !== null && hasWrongTrayItem(selectedTicket.order, selectedTicket.tray);

    if (readyToServe) {
      this.serveBg
        .setFillStyle(COLORS.sage)
        .setStrokeStyle(4, COLORS.espresso)
        .setScale(1 + pulse * 0.025);
      this.serveGlow
        .setVisible(true)
        .setStrokeStyle(4, COLORS.paper, 0.45 + pulse * 0.45)
        .setScale(1 + pulse * 0.03);
      this.serveTitleText.setText('SERVE NOW!').setFontSize('20px').setColor(COLORS.textCream);
      this.serveKeyText.setText('[SPACE]').setColor('#e8f2e5');
      this.serveStatusText.setText('★ TRAY MATCHES ★').setColor(COLORS.textCream);
    } else if (wrongTray) {
      this.serveBg.setFillStyle(COLORS.brick).setStrokeStyle(4, COLORS.espresso).setScale(1);
      this.serveGlow.setVisible(false);
      this.serveTitleText.setText('CLEAR TRAY').setFontSize('19px').setColor(COLORS.textCream);
      this.serveKeyText.setText('[SPACE]').setColor('#f7d5d1');
      this.serveStatusText.setText('WRONG ITEM (-75)').setColor(COLORS.textCream);
    } else if (selectedTicket !== null && selectedTicket.tray.length > 0) {
      this.serveBg
        .setFillStyle(COLORS.stationInstantBg)
        .setStrokeStyle(3, COLORS.amber)
        .setScale(1);
      this.serveGlow.setVisible(false);
      this.serveTitleText.setText('SERVE').setFontSize('22px').setColor(COLORS.textInk);
      this.serveKeyText.setText('[SPACE]').setColor(COLORS.textAmber);
      this.serveStatusText
        .setText(`${selectedTicket.tray.length}/${selectedTicket.order.length} ON TRAY`)
        .setColor(COLORS.textAmber);
    } else {
      this.serveBg.setFillStyle(COLORS.wallSand).setStrokeStyle(3, COLORS.espresso).setScale(1);
      this.serveGlow.setVisible(false);
      this.serveTitleText.setText('SERVE').setFontSize('22px').setColor(COLORS.textInk);
      this.serveKeyText.setText('[SPACE]').setColor(COLORS.textMuted);
      this.serveStatusText.setText('TRAY EMPTY').setColor(COLORS.textMuted);
    }
  }

  private renderCustomerSlot(
    ui: CustomerSlotUI,
    ticket: TicketState | null,
    selected: boolean,
    pulse: number,
  ): void {
    const visible = ticket !== null;
    ui.studentContainer.setVisible(visible);
    ui.bubbleContainer.setVisible(visible);
    ui.barTrack.setVisible(visible);
    ui.barFill.setVisible(visible);
    ui.timeText.setVisible(visible);
    ui.trayGroup.setVisible(visible);
    ui.emptyLabel.setVisible(!visible);
    ui.hitZone.setVisible(visible);

    if (!ticket) {
      ui.currentTicketId = null;
      ui.currentExpression = null;
      ui.counterPlateHighlight.setVisible(false);
      ui.counterPlate.setAlpha(0.5);
      ui.slotKeyBg.setFillStyle(COLORS.woodCinnamon).setAlpha(0.55);
      ui.slotKeyText.setAlpha(0.6);
      ui.activeBadge.setVisible(false);
      return;
    }

    // Detect a new student arriving -> pick SVG and gently slide in!
    if (ui.currentTicketId !== ticket.id) {
      const firstLoad = ui.currentTicketId === null;
      ui.currentTicketId = ticket.id;
      ui.currentStudentKey = this.studentKeyForTicket(ticket.id);
      ui.studentSprite.setTexture(ui.currentStudentKey);
      ui.currentExpression = null;
      if (!firstLoad) {
        this.tweens.killTweensOf(ui);
        ui.slideOffsetY = 22;
        ui.slideAlpha = 0.25;
        this.tweens.add({
          targets: ui,
          slideOffsetY: 0,
          slideAlpha: 1,
          duration: 300,
          ease: 'Back.easeOut',
        });
      }
    }

    const alpha = selected ? 1 : 0.62;
    ui.studentContainer.setAlpha(alpha * ui.slideAlpha);
    ui.bubbleContainer.setAlpha(alpha);
    ui.barTrack.setAlpha(alpha);
    ui.barFill.setAlpha(alpha);
    ui.timeText.setAlpha(alpha);
    ui.trayGroup.setAlpha(selected ? 1 : 0.8);
    ui.counterPlate
      .setFillStyle(selected ? 0x8d613e : 0x6f4729)
      .setStrokeStyle(selected ? 2.5 : 2, selected ? COLORS.paper : COLORS.espresso)
      .setAlpha(1);
    ui.counterPlateHighlight
      .setVisible(selected)
      .setStrokeStyle(3.5, COLORS.amber, 0.55 + pulse * 0.4);
    ui.slotKeyBg
      .setFillStyle(selected ? COLORS.terracotta : COLORS.woodCinnamon)
      .setAlpha(1);
    ui.slotKeyText.setAlpha(1);
    ui.activeBadge.setVisible(selected);

    // Patience ratio & colour shifts:
    // >50% sage green (#4F7A4C) -> <=50% amber (#D97736) -> <5s brick red (#B84336)
    const ratio = Math.max(0, Math.min(1, ticket.timeLeftMs / ticket.maxTimeMs));
    const isWorried = ticket.timeLeftMs < 5000;
    const isImpatient = !isWorried && ratio <= 0.5;
    const expr: Expression = isWorried ? 'worried' : isImpatient ? 'impatient' : 'happy';

    if (ui.currentExpression !== expr) {
      ui.currentExpression = expr;
      this.drawExpression(ui.faceGfx, expr);
    }

    // Subtle worried wobble when < 5 s, calm gentle breathe otherwise
    if (isWorried) {
      ui.studentContainer
        .setRotation(Math.sin(this.pulseTimeMs / 65 + ui.slot) * 0.065)
        .setY(STUDENT_BASE_Y + ui.slideOffsetY + Math.sin(this.pulseTimeMs / 90) * 1.5);
    } else {
      ui.studentContainer
        .setRotation(0)
        .setY(STUDENT_BASE_Y + ui.slideOffsetY + Math.sin(this.pulseTimeMs / 420 + ui.slot * 2) * 1.2);
    }

    const barColor = isWorried ? COLORS.brick : isImpatient ? COLORS.amber : COLORS.sage;
    const barW = 140 - 3;
    ui.barFill
      .setVisible(ratio > 0)
      .setDisplaySize(Math.max(2, barW * ratio), 8.5)
      .setFillStyle(barColor);

    const sec = Math.ceil(ticket.timeLeftMs / 1000);
    ui.timeText
      .setText(isWorried ? `! ${sec}s` : `${sec}s`)
      .setColor(isWorried ? COLORS.textBrick : isImpatient ? COLORS.textAmber : COLORS.textInk);

    // Speech bubble styling
    ui.bubbleBg
      .setFillStyle(selected ? COLORS.paper : COLORS.paperDim)
      .setStrokeStyle(selected ? 3.5 : 2.5, isWorried ? COLORS.brick : selected ? COLORS.amber : COLORS.espresso);
    ui.bubbleTail
      .setFillStyle(selected ? COLORS.paper : COLORS.paperDim)
      .setStrokeStyle(2.5, isWorried ? COLORS.brick : selected ? COLORS.amber : COLORS.espresso);

    // Match each ordered item against the tray (handles duplicate items cleanly)
    const remainingTray = [...ticket.tray];
    const fulfilledFlags = ticket.order.map((item) => {
      const idx = remainingTray.indexOf(item);
      if (idx !== -1) {
        remainingTray.splice(idx, 1);
        return true;
      }
      return false;
    });

    const isSingle = ticket.order.length === 1;
    ui.singleRow.icon.setVisible(isSingle);
    ui.singleRow.name.setVisible(isSingle);
    ui.singleRow.keyBg.setVisible(isSingle);
    ui.singleRow.keyText.setVisible(isSingle);
    ui.singleRow.doneCheck.setVisible(false);

    if (isSingle) {
      this.hideBubbleRow(ui.dualRows[0]);
      this.hideBubbleRow(ui.dualRows[1]);
      const item = ticket.order[0];
      if (item) {
        const done = Boolean(fulfilledFlags[0]);
        ui.singleRow.icon.setTexture(`canteen-${item}`).setAlpha(done ? 0.6 : 1);
        ui.singleRow.name
          .setText(ITEM_LABELS[item].toUpperCase())
          .setColor(done ? COLORS.textSage : COLORS.textInk);
        ui.singleRow.keyBg.setFillStyle(done ? COLORS.sage : COLORS.terracotta);
        ui.singleRow.keyText.setText(done ? '✓' : `[${ITEM_SHORT_KEYS[item]}]`);
        ui.singleRow.doneCheck.setVisible(done);
      }
    } else {
      const item0 = ticket.order[0];
      const item1 = ticket.order[1];
      if (item0) this.renderBubbleRow(ui.dualRows[0], item0, Boolean(fulfilledFlags[0]));
      if (item1) this.renderBubbleRow(ui.dualRows[1], item1, Boolean(fulfilledFlags[1]));
    }

    // Counter tray directly in front of the student
    if (ticket.tray.length === 0) {
      ui.trayBox.setFillStyle(COLORS.paper).setStrokeStyle(2, 0xa89278);
      ui.trayLabel.setText('TRAY: EMPTY').setColor(COLORS.textMuted);
    } else {
      const trayText = ticket.tray.map((t) => ITEM_LABELS[t].toUpperCase()).join(' + ');
      const matches = ordersMatch(ticket.order, ticket.tray);
      const wrong = hasWrongTrayItem(ticket.order, ticket.tray);
      ui.trayBox
        .setFillStyle(matches ? 0xe7f2e3 : wrong ? 0xfae5e2 : 0xf7ebd7)
        .setStrokeStyle(2.5, matches ? COLORS.sage : wrong ? COLORS.brick : COLORS.amber);
      ui.trayLabel
        .setText(matches ? `✓ ${trayText}` : wrong ? `✗ ${trayText}` : `… ${trayText}`)
        .setColor(matches ? COLORS.textSage : wrong ? COLORS.textBrick : COLORS.textAmber);
    }
  }

  private renderBubbleRow(row: BubbleOrderRowUI, item: ItemType, done: boolean): void {
    row.bg
      .setVisible(true)
      .setFillStyle(done ? COLORS.chutney : COLORS.wallCream)
      .setStrokeStyle(1.8, done ? COLORS.sage : COLORS.espresso);
    row.accentBar.setVisible(true).setFillStyle(done ? COLORS.sage : ITEM_ACCENT[item]);
    row.icon.setVisible(true).setTexture(`canteen-${item}`).setAlpha(done ? 0.65 : 1);
    row.label
      .setVisible(true)
      .setText(ITEM_LABELS[item].toUpperCase())
      .setColor(done ? COLORS.textCream : COLORS.textInk);
    row.keyCapBg.setVisible(true).setFillStyle(done ? COLORS.sage : COLORS.terracotta);
    row.keyCapText.setVisible(true).setText(done ? '✓' : ITEM_SHORT_KEYS[item]);
  }

  private hideBubbleRow(row: BubbleOrderRowUI): void {
    row.bg.setVisible(false);
    row.accentBar.setVisible(false);
    row.icon.setVisible(false);
    row.label.setVisible(false);
    row.keyCapBg.setVisible(false);
    row.keyCapText.setVisible(false);
  }

  private renderBoss(pulse: number): void {
    const boss = this.state.boss;
    const inZone = boss.markerPos >= boss.zoneStart && boss.markerPos <= boss.zoneEnd;

    this.bossSamosaHalo
      .setFillStyle(inZone ? 0xd9e8d5 : COLORS.wallSand, 0.92)
      .setStrokeStyle(inZone ? 4 : 3, inZone ? COLORS.sage : COLORS.amber)
      .setScale(1 + (inZone ? pulse * 0.05 : pulse * 0.015));

    this.bossGrabProgressText.setText(`GRABS: ${boss.playerGrabs}/${boss.grabsRequired}`);
    for (let i = 0; i < this.bossGrabPips.length; i += 1) {
      const pip = this.bossGrabPips[i];
      if (!pip) continue;
      const got = i < boss.playerGrabs;
      pip
        .setFillStyle(got ? COLORS.chutney : COLORS.wallSand)
        .setStrokeStyle(2.5, got ? COLORS.sage : COLORS.espresso);
    }

    const pct = Math.min(100, Math.round(boss.crowdProgress * 100));
    this.bossCrowdPctText
      .setText(`${pct}%`)
      .setColor(pct >= 75 ? COLORS.textBrick : pct >= 50 ? COLORS.textAmber : COLORS.textInk);

    const fillW = Math.max(2, (CROWD_BAR_W - 6) * boss.crowdProgress);
    this.bossCrowdBarFill
      .setDisplaySize(fillW, CROWD_BAR_H - 6)
      .setFillStyle(pct >= 75 ? COLORS.brick : pct >= 50 ? COLORS.terracotta : COLORS.amber);

    for (let i = 0; i < this.bossCrowdDots.length; i += 1) {
      const dot = this.bossCrowdDots[i];
      if (!dot) continue;
      const filled = i < boss.crowdGrabs;
      dot
        .setFillStyle(filled ? COLORS.brick : COLORS.wallSand)
        .setStrokeStyle(2, COLORS.espresso);
    }

    this.bossCrowdStatusText
      .setText(
        pct >= 75
          ? '! HANDS ON THE PLATE !'
          : pct >= 50
            ? 'CROWD CLOSING IN!'
            : 'HUNGRY MOB APPROACHING',
      )
      .setColor(pct >= 75 ? COLORS.textBrick : pct >= 50 ? COLORS.textAmber : COLORS.textMuted);

    const reachOffset = boss.crowdProgress * 64;
    this.bossHandsContainer.setX(WIDTH - 10 - reachOffset);

    const zoneW = Math.max(12, (boss.zoneEnd - boss.zoneStart) * BOSS_BAR_W);
    const zoneCenterX = BOSS_BAR_X + ((boss.zoneStart + boss.zoneEnd) / 2) * BOSS_BAR_W;
    this.bossZoneRect
      .setX(zoneCenterX)
      .setSize(zoneW, BOSS_BAR_H - 8)
      .setDisplaySize(zoneW, BOSS_BAR_H - 8)
      .setFillStyle(inZone ? COLORS.sage : COLORS.chutney)
      .setStrokeStyle(3, inZone ? COLORS.paper : COLORS.sage);
    this.bossZoneLabel.setX(zoneCenterX);

    const markerX = BOSS_BAR_X + boss.markerPos * BOSS_BAR_W;
    this.bossMarker
      .setX(markerX)
      .setFillStyle(inZone ? COLORS.sage : COLORS.espresso)
      .setScale(inZone ? 1.1 : 1, 1);
    this.bossMarkerStripe.setX(markerX);
    this.bossMarkerPtr.setX(markerX).setFillStyle(inZone ? COLORS.chutney : COLORS.terracotta);

    const roundNum = Math.min(boss.grabsRequired, boss.playerGrabs + 1);
    const roundNote =
      roundNum === boss.grabsRequired
        ? 'FINAL GRAB — FAST & TIGHT!'
        : roundNum === boss.grabsRequired - 1
          ? 'INTENSE — FASTER & TIGHTER!'
          : roundNum >= 2
            ? 'FASTER!'
            : 'HIT THE GREEN ZONE';
    this.bossRoundText.setText(`ROUND ${roundNum}/${boss.grabsRequired}  •  ${roundNote}`);

    if (inZone) {
      this.bossGrabBg
        .setFillStyle(COLORS.sage)
        .setStrokeStyle(4, COLORS.espresso)
        .setScale(1 + pulse * 0.025);
      this.bossGrabGlow
        .setVisible(true)
        .setStrokeStyle(4, COLORS.paper, 0.45 + pulse * 0.45)
        .setScale(1 + pulse * 0.03);
      this.bossGrabTitle.setText('GRAB NOW!').setColor(COLORS.textCream);
      this.bossGrabSub.setText('★ IN THE GREEN ZONE! [SPACE] ★').setColor('#e8f2e5');
    } else {
      this.bossGrabBg.setFillStyle(COLORS.terracotta).setStrokeStyle(4, COLORS.espresso).setScale(1);
      this.bossGrabGlow.setVisible(false);
      this.bossGrabTitle.setText('GRAB SAMOSA!').setColor(COLORS.textCream);
      this.bossGrabSub.setText('[SPACE]  •  OR TAP ANYWHERE').setColor('#f5e6d3');
    }
  }

  private cleanup(): void {
    this.tickEvent?.remove();
    for (const key of this.keys) {
      key.removeAllListeners();
    }
    this.keys = [];
    for (const label of this.activeFloats) {
      this.tweens.killTweensOf(label);
      label.destroy();
    }
    this.activeFloats.clear();
    for (const puff of this.activeSteam) {
      this.tweens.killTweensOf(puff);
      puff.destroy();
    }
    this.activeSteam.clear();
    for (const reaction of this.activeReactions) {
      this.tweens.killTweensOf(reaction);
      reaction.destroy();
    }
    this.activeReactions.clear();
  }
}
