/**
 * Pure game rules, state transitions, and scoring for "Maggi at 2 AM" (Hostel Mission).
 * ZERO Phaser imports — completely deterministic and unit-testable.
 */

export type MissionOutcome = 'win' | 'lose';
export type MissionStatus = 'playing' | 'won' | 'lost';
export type TitleId = 'masterchef' | 'confiscated' | 'hungry';
export type StageNumber = 1 | 2 | 3;

export type WardenPatrolPhase = 'far' | 'approaching' | 'near';
export type WardenDoorPhase = 'closed' | 'warning' | 'open';
export type Stage1ItemId = 'kettle' | 'maggi' | 'water';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface Stage1Item {
  id: Stage1ItemId;
  label: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface HostelMate {
  id: number;
  slotIndex: 0 | 1 | 2 | 3;
  patience: number;
  maxPatience: number;
  line: string;
}

export interface StageEvent {
  type:
    | 'item_collected'
    | 'creak'
    | 'stage_cleared'
    | 'whistle_warning'
    | 'warden_warning'
    | 'warden_door_open'
    | 'warden_door_closed'
    | 'mate_spawned'
    | 'mate_fed'
    | 'mate_shouted';
  label?: string;
  slotIndex?: number;
  x?: number;
  y?: number;
}

export interface StepInput {
  /** Normalized movement vector for Stage 1 (-1..1). */
  moveX?: number;
  moveY?: number;
  /** Stage 2: hold to heat kettle. Stage 3: hold to hide kettle from warden. */
  holdAction?: boolean;
  /** Stage 3: slot index (0..3) tapped/pressed to feed a hostel mate this tick. */
  feedSlot?: number | null;
}

export interface HostelGameState {
  isDemo: boolean;
  status: MissionStatus;
  stage: StageNumber;
  stageTimeRemaining: number;
  stageElapsed: number;
  totalElapsed: number;

  // Shared noise & score tracking
  noise: number;
  peakNoise: number;
  score: number;
  outcome: MissionOutcome | null;
  titleId: TitleId | null;
  reason: string;

  // Stage 1: Top-down scavenge
  playerX: number;
  playerY: number;
  isMoving: boolean;
  onCreakyTile: boolean;
  items: Stage1Item[];
  plugReady: boolean;

  // Stage 2: Boil without whistle
  boilProgress: number;
  isHeating: boolean;
  wardenPatrolPhase: WardenPatrolPhase;
  /** 0 = far down corridor, 1 = right outside room door */
  wardenProximity: number;
  whistleExposure: number;

  // Stage 3: Boss — hostel mates + warden door checks
  isHiding: boolean;
  wardenDoorPhase: WardenDoorPhase;
  /** Seconds remaining in current warning or open phase */
  wardenDoorPhaseRemaining: number;
  doorExposedTime: number;
  mates: HostelMate[];
  matesFed: number;
  nextMateId: number;
  nextMateSpawnAt: number;
  lastWardenCheckIndex: number;

  // Events emitted during the latest step() for scene visual/audio feedback
  events: StageEvent[];
}

export const STAGE_DURATIONS: Record<StageNumber, number> = {
  1: 35,
  2: 45,
  3: 40,
};

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

export const ROOM_BOUNDS: Rect = {
  x: 64,
  y: 86,
  w: 832,
  h: 410,
};

export const PLAYER_START: Point = { x: 112, y: 138 };
export const PLAYER_RADIUS = 16;
export const PLAYER_SPEED = 94; // px/s — deliberate stealth tiptoe pace
export const ITEM_PICKUP_RADIUS = 34;
export const PLUG_POINT: Point & { radius: number } = { x: 480, y: 268, radius: 36 };

export const STAGE1_OBSTACLES: readonly Rect[] = [
  { x: 184, y: 108, w: 120, h: 60, label: 'BUNK BED' },
  { x: 416, y: 156, w: 128, h: 66, label: 'STUDY DESK' },
  { x: 668, y: 108, w: 72, h: 112, label: 'ALMIRAH' },
  { x: 224, y: 332, w: 124, h: 58, label: 'TRUNK' },
  { x: 564, y: 330, w: 144, h: 64, label: 'ROOMIE BED' },
];

export const STAGE1_CREAKY_TILES: readonly Rect[] = [
  { x: 266, y: 206, w: 94, h: 58 },
  { x: 432, y: 92, w: 96, h: 52 },
  { x: 576, y: 238, w: 92, h: 58 },
  { x: 400, y: 376, w: 116, h: 58 },
  { x: 786, y: 248, w: 88, h: 64 },
];

// Noise & gameplay tuning constants
export const NOISE_MAX = 100;
export const STAGE1_WALK_NOISE_PER_SEC = 1.4;
export const STAGE1_CREAK_NOISE_PER_SEC = 28;
export const STAGE1_PICKUP_NOISE = 3;
export const STAGE1_NOISE_DECAY_PER_SEC = 10;

export const STAGE2_BOIL_RATE_PER_SEC = 3.78;
export const STAGE2_HEAT_NOISE_PER_SEC = 5.2;
export const STAGE2_WHISTLE_NOISE_PER_SEC = 62;
export const STAGE2_WHISTLE_FAIL_SECONDS = 0.45;
export const STAGE2_NOISE_DECAY_PER_SEC = 12;

export const STAGE3_NOISE_DECAY_PER_SEC = 7.5;
export const STAGE3_FEED_NOISE = 1.5;
export const STAGE3_SHOUT_NOISE = 34;
export const STAGE3_DOOR_EXPOSED_FAIL_SECONDS = 0.2;
export const STAGE3_MIN_WARDEN_WARNING_SECONDS = 1.0;

export interface PatrolWindow {
  approachingStart: number;
  nearStart: number;
  nearEnd: number;
}

/**
 * Deterministic warden corridor patrol windows across Stage 2 (0..45s).
 * Total near-danger time = 12.0s; safe 'far' time = 26.7s; 'approaching' time = 6.3s.
 */
export const STAGE2_PATROL_WINDOWS: readonly PatrolWindow[] = [
  { approachingStart: 6.0, nearStart: 7.8, nearEnd: 10.6 },
  { approachingStart: 16.6, nearStart: 18.2, nearEnd: 21.2 },
  { approachingStart: 27.2, nearStart: 28.7, nearEnd: 31.9 },
  { approachingStart: 37.9, nearStart: 39.3, nearEnd: 42.3 },
];

export interface WardenDoorCheck {
  warningStart: number;
  openStart: number;
  openEnd: number;
}

/**
 * Deterministic warden door checks across Stage 3 (0..40s).
 * Every check gives strictly >= 1.4s of warning before the door opens (requirement >= 1.0s).
 */
export const STAGE3_WARDEN_CHECKS: readonly WardenDoorCheck[] = [
  { warningStart: 6.5, openStart: 8.3, openEnd: 10.5 },
  { warningStart: 16.0, openStart: 17.6, openEnd: 20.0 },
  { warningStart: 25.5, openStart: 27.0, openEnd: 29.4 },
  { warningStart: 34.5, openStart: 35.9, openEnd: 38.3 },
];

const MATE_LINES = [
  'Bro is that Maggi??',
  'Ek bite de de pls',
  'Hostel tax!!',
  'Smells crazy good',
  'Just one forkful bro',
  'Dont gatekeep Maggi!',
] as const;

const MATE_FED_REPLIES = [
  'W bro!',
  'Peak Maggi!',
  'Respect!',
  'GOAT chef!',
  'Valid.',
] as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Score formula: 1000 minus 5 for each point of the highest noise level reached, clamped 0-1000.
 */
export function calculateScore(peakNoise: number): number {
  if (!Number.isFinite(peakNoise)) return 0;
  const effectivePeak = Math.max(0, peakNoise);
  return clamp(Math.round(1000 - 5 * effectivePeak), 0, 1000);
}

export function createStage1Items(): Stage1Item[] {
  return [
    { id: 'kettle', label: 'Kettle', x: 828, y: 144, collected: false },
    { id: 'maggi', label: 'Maggi', x: 818, y: 446, collected: false },
    { id: 'water', label: 'Water', x: 142, y: 438, collected: false },
  ];
}

export function createInitialState(options: { isDemo?: boolean } = {}): HostelGameState {
  const isDemo = Boolean(options.isDemo);
  const startStage: StageNumber = isDemo ? 2 : 1;

  return {
    isDemo,
    status: 'playing',
    stage: startStage,
    stageTimeRemaining: STAGE_DURATIONS[startStage],
    stageElapsed: 0,
    totalElapsed: 0,

    noise: 0,
    peakNoise: 0,
    score: 1000,
    outcome: null,
    titleId: null,
    reason: '',

    playerX: PLAYER_START.x,
    playerY: PLAYER_START.y,
    isMoving: false,
    onCreakyTile: false,
    items: createStage1Items(),
    plugReady: false,

    boilProgress: 0,
    isHeating: false,
    wardenPatrolPhase: 'far',
    wardenProximity: 0,
    whistleExposure: 0,

    isHiding: false,
    wardenDoorPhase: 'closed',
    wardenDoorPhaseRemaining: 0,
    doorExposedTime: 0,
    mates: [],
    matesFed: 0,
    nextMateId: 1,
    nextMateSpawnAt: 2.0,
    lastWardenCheckIndex: -1,

    events: [],
  };
}

export function getStage2PatrolStatus(stageElapsed: number): {
  phase: WardenPatrolPhase;
  proximity: number;
} {
  for (const w of STAGE2_PATROL_WINDOWS) {
    if (stageElapsed >= w.nearStart && stageElapsed < w.nearEnd) {
      return { phase: 'near', proximity: 1 };
    }
    if (stageElapsed >= w.approachingStart && stageElapsed < w.nearStart) {
      const span = Math.max(0.01, w.nearStart - w.approachingStart);
      const t = (stageElapsed - w.approachingStart) / span;
      return { phase: 'approaching', proximity: clamp(0.35 + t * 0.65, 0, 1) };
    }
  }

  // Compute smooth corridor ambient proximity when far away
  let minDistance = 999;
  for (const w of STAGE2_PATROL_WINDOWS) {
    if (stageElapsed < w.approachingStart) {
      minDistance = Math.min(minDistance, w.approachingStart - stageElapsed);
    } else if (stageElapsed >= w.nearEnd) {
      minDistance = Math.min(minDistance, stageElapsed - w.nearEnd);
    }
  }
  const farProx = clamp(0.32 - minDistance * 0.08, 0.05, 0.32);
  return { phase: 'far', proximity: farProx };
}

export function getStage3DoorStatus(stageElapsed: number): {
  phase: WardenDoorPhase;
  remaining: number;
  checkIndex: number;
} {
  for (let i = 0; i < STAGE3_WARDEN_CHECKS.length; i++) {
    const check = STAGE3_WARDEN_CHECKS[i]!;
    if (stageElapsed >= check.warningStart && stageElapsed < check.openStart) {
      return {
        phase: 'warning',
        remaining: Math.max(0, check.openStart - stageElapsed),
        checkIndex: i,
      };
    }
    if (stageElapsed >= check.openStart && stageElapsed < check.openEnd) {
      return {
        phase: 'open',
        remaining: Math.max(0, check.openEnd - stageElapsed),
        checkIndex: i,
      };
    }
  }
  return { phase: 'closed', remaining: 0, checkIndex: -1 };
}

export function isPointInRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function circleIntersectsRect(cx: number, cy: number, radius: number, rect: Rect): boolean {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

function applyNoiseDelta(state: HostelGameState, delta: number): void {
  state.noise = clamp(state.noise + delta, 0, NOISE_MAX);
  if (state.noise > state.peakNoise) {
    state.peakNoise = state.noise;
  }
}

function markWin(state: HostelGameState, reason: string): HostelGameState {
  state.status = 'won';
  state.outcome = 'win';
  state.titleId = 'masterchef';
  state.reason = reason;
  state.score = calculateScore(state.peakNoise);
  return state;
}

function markLoss(state: HostelGameState, titleId: TitleId, reason: string): HostelGameState {
  state.status = 'lost';
  state.outcome = 'lose';
  state.titleId = titleId;
  state.reason = reason;
  state.score = 0;
  return state;
}

function advanceStage(state: HostelGameState, nextStage: StageNumber): void {
  state.events.push({ type: 'stage_cleared', label: `Stage ${state.stage} cleared!` });
  state.stage = nextStage;
  state.stageTimeRemaining = STAGE_DURATIONS[nextStage];
  state.stageElapsed = 0;
  state.isMoving = false;
  state.onCreakyTile = false;
  state.isHeating = false;
  state.whistleExposure = 0;
  state.isHiding = false;
  state.doorExposedTime = 0;
  state.wardenPatrolPhase = 'far';
  state.wardenProximity = 0.05;
  state.wardenDoorPhase = 'closed';
  state.wardenDoorPhaseRemaining = 0;
  state.mates = [];
  state.nextMateSpawnAt = 2.0;
  state.lastWardenCheckIndex = -1;
}

function resolveStage1Movement(
  state: HostelGameState,
  moveX: number,
  moveY: number,
  dt: number,
): void {
  const mag = Math.hypot(moveX, moveY);
  if (mag < 0.01) {
    state.isMoving = false;
    state.onCreakyTile = STAGE1_CREAKY_TILES.some((tile) =>
      isPointInRect(state.playerX, state.playerY, tile),
    );
    return;
  }

  const nx = mag > 1 ? moveX / mag : moveX;
  const ny = mag > 1 ? moveY / mag : moveY;
  const stepX = nx * PLAYER_SPEED * dt;
  const stepY = ny * PLAYER_SPEED * dt;

  const minX = ROOM_BOUNDS.x + PLAYER_RADIUS;
  const maxX = ROOM_BOUNDS.x + ROOM_BOUNDS.w - PLAYER_RADIUS;
  const minY = ROOM_BOUNDS.y + PLAYER_RADIUS;
  const maxY = ROOM_BOUNDS.y + ROOM_BOUNDS.h - PLAYER_RADIUS;

  const prevX = state.playerX;
  const prevY = state.playerY;

  // Axis-separated collision for smooth sliding around hostel furniture
  const candX = clamp(state.playerX + stepX, minX, maxX);
  const blockedX = STAGE1_OBSTACLES.some((obs) =>
    circleIntersectsRect(candX, state.playerY, PLAYER_RADIUS, obs),
  );
  if (!blockedX) {
    state.playerX = candX;
  }

  const candY = clamp(state.playerY + stepY, minY, maxY);
  const blockedY = STAGE1_OBSTACLES.some((obs) =>
    circleIntersectsRect(state.playerX, candY, PLAYER_RADIUS, obs),
  );
  if (!blockedY) {
    state.playerY = candY;
  }

  state.isMoving = Math.hypot(state.playerX - prevX, state.playerY - prevY) > 0.01;
  state.onCreakyTile = STAGE1_CREAKY_TILES.some((tile) =>
    isPointInRect(state.playerX, state.playerY, tile),
  );
}

function stepStage1(state: HostelGameState, input: StepInput, dt: number): HostelGameState {
  resolveStage1Movement(state, input.moveX ?? 0, input.moveY ?? 0, dt);

  if (state.isMoving) {
    if (state.onCreakyTile) {
      applyNoiseDelta(state, STAGE1_CREAK_NOISE_PER_SEC * dt);
      state.events.push({ type: 'creak', x: state.playerX, y: state.playerY });
    } else {
      applyNoiseDelta(state, STAGE1_WALK_NOISE_PER_SEC * dt);
    }
  } else {
    applyNoiseDelta(state, -STAGE1_NOISE_DECAY_PER_SEC * dt);
  }

  // Item pickups
  for (const item of state.items) {
    if (!item.collected) {
      const dist = Math.hypot(state.playerX - item.x, state.playerY - item.y);
      if (dist <= ITEM_PICKUP_RADIUS + PLAYER_RADIUS) {
        item.collected = true;
        applyNoiseDelta(state, STAGE1_PICKUP_NOISE);
        state.events.push({
          type: 'item_collected',
          label: item.label,
          x: item.x,
          y: item.y,
        });
      }
    }
  }

  state.plugReady = state.items.every((item) => item.collected);

  // Noise limit check
  if (state.noise >= NOISE_MAX) {
    return markLoss(
      state,
      'confiscated',
      'Those floorboard creaks woke the entire wing and the warden confiscated your kettle.',
    );
  }

  // Stage 1 win check BEFORE timeout check (tie-breaker favors WIN / CLEAR)
  const reachedPlug =
    state.plugReady &&
    Math.hypot(state.playerX - PLUG_POINT.x, state.playerY - PLUG_POINT.y) <=
      PLUG_POINT.radius + PLAYER_RADIUS;

  if (reachedPlug) {
    advanceStage(state, 2);
    return state;
  }

  if (state.stageTimeRemaining <= 0) {
    return markLoss(
      state,
      'hungry',
      'Took too long sneaking around in the dark—your stomach gave up and you slept hungry.',
    );
  }

  return state;
}

function stepStage2(state: HostelGameState, input: StepInput, dt: number): HostelGameState {
  const isHeating = Boolean(input.holdAction);
  state.isHeating = isHeating;

  const patrol = getStage2PatrolStatus(state.stageElapsed);
  state.wardenPatrolPhase = patrol.phase;
  state.wardenProximity = patrol.proximity;

  if (isHeating) {
    state.boilProgress = clamp(state.boilProgress + STAGE2_BOIL_RATE_PER_SEC * dt, 0, 100);
    if (patrol.phase === 'near') {
      state.whistleExposure += dt;
      applyNoiseDelta(state, STAGE2_WHISTLE_NOISE_PER_SEC * dt);
      state.events.push({ type: 'whistle_warning' });
    } else {
      state.whistleExposure = Math.max(0, state.whistleExposure - dt * 2);
      applyNoiseDelta(state, STAGE2_HEAT_NOISE_PER_SEC * dt);
    }
  } else {
    state.whistleExposure = Math.max(0, state.whistleExposure - dt * 2);
    applyNoiseDelta(state, -STAGE2_NOISE_DECAY_PER_SEC * dt);
  }

  // Caught by whistle or noise limit
  if (state.whistleExposure >= STAGE2_WHISTLE_FAIL_SECONDS) {
    return markLoss(
      state,
      'confiscated',
      'Your kettle whistled like a Rajdhani Express right outside the warden’s ears!',
    );
  }
  if (state.noise >= NOISE_MAX) {
    return markLoss(
      state,
      'confiscated',
      'The kettle roar echoed down the hostel corridor—warden knocked and seized everything.',
    );
  }

  // Stage 2 completion check BEFORE timeout check (winning + timing out = WIN)
  if (state.boilProgress >= 100) {
    if (state.isDemo) {
      return markWin(
        state,
        'Perfectly boiled 2 AM Maggi right under the warden’s nose! Demo mastered.',
      );
    }
    advanceStage(state, 3);
    return state;
  }

  if (state.stageTimeRemaining <= 0) {
    return markLoss(
      state,
      'hungry',
      'Half-raw crunchy Maggi at 2:30 AM... couldn’t finish boiling in time and slept hungry.',
    );
  }

  return state;
}

function stepStage3(state: HostelGameState, input: StepInput, dt: number): HostelGameState {
  const isHiding = Boolean(input.holdAction);
  state.isHiding = isHiding;

  const prevDoorPhase = state.wardenDoorPhase;
  const door = getStage3DoorStatus(state.stageElapsed);
  state.wardenDoorPhase = door.phase;
  state.wardenDoorPhaseRemaining = door.remaining;

  if (door.phase !== prevDoorPhase) {
    if (door.phase === 'warning') {
      state.lastWardenCheckIndex = door.checkIndex;
      state.events.push({ type: 'warden_warning' });
    } else if (door.phase === 'open') {
      state.events.push({ type: 'warden_door_open' });
    } else if (prevDoorPhase === 'open' && door.phase === 'closed') {
      state.doorExposedTime = 0;
      state.events.push({ type: 'warden_door_closed' });
    }
  }

  // Ambient noise decay
  applyNoiseDelta(state, -STAGE3_NOISE_DECAY_PER_SEC * dt);

  // Warden door open check
  if (door.phase === 'open') {
    if (!isHiding) {
      state.doorExposedTime += dt;
      if (state.doorExposedTime >= STAGE3_DOOR_EXPOSED_FAIL_SECONDS) {
        return markLoss(
          state,
          'confiscated',
          'The warden swung the door open and spotted your glowing kettle in 4K.',
        );
      }
    } else {
      state.doorExposedTime = 0;
    }
  } else {
    state.doorExposedTime = 0;
  }

  // Handle player feeding a mate (only when not hiding)
  if (!isHiding && input.feedSlot !== null && input.feedSlot !== undefined) {
    const idx = state.mates.findIndex((m) => m.slotIndex === input.feedSlot);
    if (idx !== -1) {
      const fedMate = state.mates[idx]!;
      state.mates.splice(idx, 1);
      state.matesFed += 1;
      applyNoiseDelta(state, STAGE3_FEED_NOISE);
      const reply = MATE_FED_REPLIES[(fedMate.id - 1) % MATE_FED_REPLIES.length];
      state.events.push({
        type: 'mate_fed',
        slotIndex: fedMate.slotIndex,
        label: reply,
      });
    }
  }

  // Spawn hungry hostel mates on a fair, escalating deterministic rhythm
  // Don't spawn right while door is open so players aren't ambushed mid-hide
  if (door.phase !== 'open' && state.stageElapsed >= state.nextMateSpawnAt) {
    const occupied = new Set(state.mates.map((m) => m.slotIndex));
    const freeSlots = ([0, 1, 2, 3] as const).filter((s) => !occupied.has(s));
    if (freeSlots.length > 0 && state.mates.length < 3) {
      const chosenSlot = freeSlots[(state.nextMateId - 1) % freeSlots.length]!;
      const maxPatience = state.stageElapsed > 22 ? 4.4 : 5.2;
      const line = MATE_LINES[(state.nextMateId - 1) % MATE_LINES.length]!;
      state.mates.push({
        id: state.nextMateId,
        slotIndex: chosenSlot,
        patience: maxPatience,
        maxPatience,
        line,
      });
      state.events.push({
        type: 'mate_spawned',
        slotIndex: chosenSlot,
        label: line,
      });
      state.nextMateId += 1;
    }
    const interval = state.stageElapsed > 24 ? 2.4 : state.stageElapsed > 12 ? 2.8 : 3.2;
    state.nextMateSpawnAt = state.stageElapsed + interval;
  }

  // Tick mate patience (mates pause their countdown while warden door is open)
  if (door.phase !== 'open') {
    const remainingMates: HostelMate[] = [];
    for (const mate of state.mates) {
      mate.patience -= dt;
      if (mate.patience <= 0) {
        applyNoiseDelta(state, STAGE3_SHOUT_NOISE);
        state.events.push({
          type: 'mate_shouted',
          slotIndex: mate.slotIndex,
          label: 'BRO MAGGI?!',
        });
      } else {
        remainingMates.push(mate);
      }
    }
    state.mates = remainingMates;
  }

  // Check noise threshold
  if (state.noise >= NOISE_MAX) {
    return markLoss(
      state,
      'confiscated',
      'Hungry hostel mates shouted across the floor and summoned the warden!',
    );
  }

  // Stage 3 WIN: survive until timer reaches 0 (winning & timing out simultaneously = WIN)
  if (state.stageTimeRemaining <= 0) {
    return markWin(
      state,
      `Devoured hot 2 AM Maggi, shared ${state.matesFed} bites, and dodged the warden like a legend!`,
    );
  }

  return state;
}

/**
 * Advances the mission simulation by dt seconds (pure mutation on a shallow-cloned state).
 */
export function stepGame(
  prevState: HostelGameState,
  input: StepInput,
  rawDt: number,
): HostelGameState {
  if (prevState.status !== 'playing') {
    return { ...prevState, events: [] };
  }

  const dt = Math.max(0, rawDt);
  const state: HostelGameState = {
    ...prevState,
    items: prevState.items.map((item) => ({ ...item })),
    mates: prevState.mates.map((mate) => ({ ...mate })),
    events: [],
  };

  if (dt === 0) {
    return state;
  }

  state.stageElapsed += dt;
  state.totalElapsed += dt;
  state.stageTimeRemaining = Math.max(0, state.stageTimeRemaining - dt);

  let next: HostelGameState;
  if (state.stage === 1) {
    next = stepStage1(state, input, dt);
  } else if (state.stage === 2) {
    next = stepStage2(state, input, dt);
  } else {
    next = stepStage3(state, input, dt);
  }

  if (next.status === 'playing') {
    next.score = calculateScore(next.peakNoise);
  }

  return next;
}
