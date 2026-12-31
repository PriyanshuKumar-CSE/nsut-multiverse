import type { MissionResult, Stage } from '../../core/mission';

export type { Stage };

export type ItemType =
  | 'chai'
  | 'momos'
  | 'biscuit'
  | 'maggi'
  | 'cold_coffee'
  | 'patties'
  | 'bread_pakora';

export type GameStatus = 'playing' | 'won' | 'lost';

export type TitleId = 'win' | 'samosa' | 'rush';

export type MissionOutcome = 'win' | 'lose';

export interface CanteenMissionResult extends MissionResult {
  titleId: TitleId;
}

export interface StationState {
  item: ItemType;
  status: 'idle' | 'brewing' | 'ready';
  elapsedMs: number;
  durationMs: number;
}

export interface TicketState {
  id: number;
  slot: 0 | 1 | 2;
  order: ItemType[];
  tray: ItemType[];
  timeLeftMs: number;
  maxTimeMs: number;
}

export interface BossState {
  markerPos: number; // 0..1
  markerDir: 1 | -1;
  speed: number; // bar widths per second
  zoneStart: number; // 0..1
  zoneEnd: number; // 0..1
  playerGrabs: number;
  grabsRequired: number;
  crowdProgress: number; // 0..1 (1 = crowd gets the samosa)
  /** The marker stands still this long, and presses do nothing. */
  waitMs: number;
  /** Why it stands still. After a hit, the next round starts when it moves again. */
  waitingFor: 'start' | 'hit' | 'miss' | null;
}

export type FeedbackTone = 'info' | 'good' | 'bad';

export interface FeedbackMessage {
  text: string;
  tone: FeedbackTone;
}

export interface CanteenState {
  status: GameStatus;
  stage: Stage;
  startStage: Stage;
  isDemo: boolean;
  maxStage: Stage;
  stageTimeLeftMs: number;
  stageDurationMs: number;
  stageServed: number;
  stageTarget: number;
  /** Customers who have come in this stage. */
  stageArrived: number;
  totalServed: number;
  totalElapsedMs: number;
  expiredTickets: number;
  wrongTrays: number;
  missedGrabs: number;
  score: number;
  tickets: Array<TicketState | null>; // always length 3
  selectedTicketSlot: 0 | 1 | 2 | null;
  /** Until the next customer. It waits at 0 while the counter is full. */
  nextArrivalMs: number;
  stations: Record<ItemType, StationState>;
  boss: BossState;
  nextTicketId: number;
  lastFeedback: FeedbackMessage | null;
  result: CanteenMissionResult | null;
}

export interface CreateStateOptions {
  startStage?: Stage;
  isDemo?: boolean;
  maxStage?: Stage;
  rng?: () => number;
  /** Optional explicit order sequences per stage (useful for deterministic tests). */
  presetOrders?: Partial<Record<1 | 2, ItemType[][]>>;
}

export interface StageConfig {
  durationMs: number;
  targetServed: number;
  orderSize: 1 | 2;
  /** How many customers are there when the stage begins. */
  startWith: 1 | 2 | 3;
  /** Then one more comes this often, so even a very fast player can't rush the lunch hour. */
  arrivalEveryMs: number;
  ticketLifetimeMs: number;
}

export const STARTING_SCORE = 1000;
export const MAX_SCORE = 1000;
export const MIN_SCORE = 0;

export const EXPIRED_TICKET_PENALTY = 150;
export const WRONG_TRAY_PENALTY = 75;
export const MISSED_GRAB_PENALTY = 50;

export const MAX_EXPIRED_TICKETS = 3;
export const BOSS_GRABS_REQUIRED = 6;

export const ITEM_TYPES: readonly ItemType[] = [
  'chai',
  'momos',
  'biscuit',
  'maggi',
  'cold_coffee',
  'patties',
  'bread_pakora',
];

export const STATION_DURATION_MS: Record<ItemType, number> = {
  chai: 3000,
  momos: 5000,
  biscuit: 0,
  maggi: 4000,
  cold_coffee: 3000,
  patties: 0,
  bread_pakora: 4000,
};

export const STAGE_CONFIGS: Record<1 | 2, StageConfig> = {
  1: { durationMs: 62_000, targetServed: 9, orderSize: 1, startWith: 2, arrivalEveryMs: 5_500, ticketLifetimeMs: 24_000 },
  2: { durationMs: 78_000, targetServed: 8, orderSize: 2, startWith: 2, arrivalEveryMs: 7_500, ticketLifetimeMs: 30_000 },
};

export const STAGE_3_DURATION_MS = 35_000;
/** Nobody can press before they have seen the bar. */
export const BOSS_START_WAIT_MS = 2_000;
export const HIT_WAIT_MS = 1_300;
/** A miss freezes the marker, and the crowd uses that time. Pressing all the time doesn't win. */
export const MISS_WAIT_MS = 700;
export const MISS_COSTS_MS = 1_500;

export const BOSS_ROUNDS: ReadonlyArray<{ speed: number; zoneWidth: number }> = [
  { speed: 0.55, zoneWidth: 0.26 },
  { speed: 0.65, zoneWidth: 0.23 },
  { speed: 0.75, zoneWidth: 0.2 },
  { speed: 0.85, zoneWidth: 0.18 },
  { speed: 0.95, zoneWidth: 0.16 },
  { speed: 1.05, zoneWidth: 0.14 },
];

export const TITLES: Record<TitleId, string> = {
  win: 'Samosa Supremacy',
  samosa: 'Bro Came Late',
  rush: 'Khulle Nahi Hain',
};

export const ITEM_LABELS: Record<ItemType, string> = {
  chai: 'Chai',
  momos: 'Momos',
  biscuit: 'Biscuit',
  maggi: 'Maggi',
  cold_coffee: 'Cold Coffee',
  patties: 'Patties',
  bread_pakora: 'Bread Pakora',
};

export const ITEM_SHORT_KEYS: Record<ItemType, string> = {
  chai: 'Q',
  momos: 'W',
  biscuit: 'E',
  maggi: 'R',
  cold_coffee: 'A',
  patties: 'S',
  bread_pakora: 'D',
};

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return MIN_SCORE;
  return Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.round(value)));
}

export function computeScore(
  expiredTickets: number,
  wrongTrays: number,
  missedGrabs: number,
): number {
  const raw =
    STARTING_SCORE -
    expiredTickets * EXPIRED_TICKET_PENALTY -
    wrongTrays * WRONG_TRAY_PENALTY -
    missedGrabs * MISSED_GRAB_PENALTY;
  return clampScore(raw);
}

function createEmptyStations(): Record<ItemType, StationState> {
  const stations = {} as Record<ItemType, StationState>;
  for (const item of ITEM_TYPES) {
    stations[item] = {
      item,
      status: 'idle',
      elapsedMs: 0,
      durationMs: STATION_DURATION_MS[item],
    };
  }
  return stations;
}

function createBossZone(roundIndex: number, rng: () => number): Pick<BossState, 'speed' | 'zoneStart' | 'zoneEnd'> {
  const clampedIdx = Math.max(0, Math.min(BOSS_ROUNDS.length - 1, roundIndex));
  const round = BOSS_ROUNDS[clampedIdx];
  if (!round) {
    throw new Error(`Invalid boss round index: ${clampedIdx}`);
  }
  const minCenter = 0.25;
  const maxCenter = 0.75;
  const r = Math.max(0, Math.min(0.9999, rng()));
  const center = minCenter + r * (maxCenter - minCenter);
  const half = round.zoneWidth / 2;
  const zoneStart = Math.max(0.02, Math.min(0.98 - round.zoneWidth, center - half));
  const zoneEnd = zoneStart + round.zoneWidth;
  return {
    speed: round.speed,
    zoneStart,
    zoneEnd,
  };
}

function createIdleBossState(rng: () => number): BossState {
  const zone = createBossZone(0, rng);
  return {
    markerPos: 0,
    markerDir: 1,
    speed: zone.speed,
    zoneStart: zone.zoneStart,
    zoneEnd: zone.zoneEnd,
    playerGrabs: 0,
    grabsRequired: BOSS_GRABS_REQUIRED,
    crowdProgress: 0,
    waitMs: BOSS_START_WAIT_MS,
    waitingFor: 'start',
  };
}

function pickRandomItem(rng: () => number): ItemType {
  const r = Math.max(0, Math.min(0.9999, rng()));
  const index = Math.floor(r * ITEM_TYPES.length);
  return ITEM_TYPES[index] ?? 'chai';
}

function generateOrder(
  stage: 1 | 2,
  spawnIndex: number,
  rng: () => number,
  presetOrders?: Partial<Record<1 | 2, ItemType[][]>>,
): ItemType[] {
  const presets = presetOrders?.[stage];
  if (presets && presets[spawnIndex]) {
    return [...presets[spawnIndex]];
  }

  const size = STAGE_CONFIGS[stage].orderSize;
  if (stage === 1 && spawnIndex < 3) {
    // First 3 tickets in Stage 1 draw from the full menu without repeating the exact same starter trio every time.
    const starterPool: ItemType[] = ['chai', 'momos', 'biscuit', 'maggi', 'cold_coffee', 'patties', 'bread_pakora'];
    const r = Math.max(0, Math.min(0.9999, rng()));
    const offset = Math.floor(r * starterPool.length);
    const pick = starterPool[(offset + spawnIndex * 2) % starterPool.length];
    if (pick) return [pick];
  }

  // Two of the same can't cook side by side, so an order never has them.
  const first = pickRandomItem(rng);
  if (size === 1) return [first];
  const others = ITEM_TYPES.filter((item) => item !== first);
  return [first, others[Math.floor(Math.max(0, Math.min(0.9999, rng())) * others.length)] ?? 'chai'];
}

export function ordersMatch(order: readonly ItemType[], tray: readonly ItemType[]): boolean {
  if (order.length !== tray.length) return false;
  const a = [...order].sort();
  const b = [...tray].sort();
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function countActiveTickets(tickets: Array<TicketState | null>): number {
  let count = 0;
  for (let i = 0; i < 3; i += 1) {
    if (tickets[i] !== null) count += 1;
  }
  return count;
}

function setFeedback(state: CanteenState, text: string, tone: FeedbackTone): CanteenState {
  state.lastFeedback = { text, tone };
  return state;
}

function finishGame(
  state: CanteenState,
  outcome: MissionOutcome,
  titleId: TitleId,
  reason: string,
): CanteenState {
  const score = computeScore(state.expiredTickets, state.wrongTrays, state.missedGrabs);
  state.score = score;
  state.status = outcome === 'win' ? 'won' : 'lost';
  state.result = {
    outcome,
    score,
    titleId,
    reason,
  };
  return state;
}

function setupStage(
  state: CanteenState,
  stage: Stage,
  rng: () => number,
  presetOrders?: Partial<Record<1 | 2, ItemType[][]>>,
): CanteenState {
  state.stage = stage;
  state.stageServed = 0;
  state.stageArrived = 0;
  state.stations = createEmptyStations();

  if (stage === 3) {
    state.stageDurationMs = STAGE_3_DURATION_MS;
    state.stageTimeLeftMs = STAGE_3_DURATION_MS;
    state.stageTarget = BOSS_GRABS_REQUIRED;
    state.tickets = [null, null, null];
    state.selectedTicketSlot = null;
    state.boss = createIdleBossState(rng);
    return setFeedback(state, `Last samosa! Grab in the green zone ${BOSS_GRABS_REQUIRED} times.`, 'info');
  }

  const config = STAGE_CONFIGS[stage];
  state.stageDurationMs = config.durationMs;
  state.stageTimeLeftMs = config.durationMs;
  state.stageTarget = config.targetServed;
  state.tickets = [null, null, null];

  state.selectedTicketSlot = null;
  for (let count = 0; count < config.startWith; count += 1) seatCustomer(state, rng, presetOrders);
  state.nextArrivalMs = config.arrivalEveryMs;
  state.selectedTicketSlot = 0;
  return setFeedback(
    state,
    stage === 1
      ? `Lunch rush! Serve ${config.targetServed} trays.`
      : `Double orders! Serve ${config.targetServed} trays. Cook side by side.`,
    'info',
  );
}

/**
 * Tracks a per-state RNG & preset map without polluting serialized state snapshots.
 */
interface StateMeta {
  rng: () => number;
  presetOrders?: Partial<Record<1 | 2, ItemType[][]>>;
}

const stateMeta = new WeakMap<CanteenState, StateMeta>();

function getMeta(state: CanteenState): StateMeta {
  const existing = stateMeta.get(state);
  if (existing) return existing;
  const fallback: StateMeta = {
    rng: Math.random,
  };
  stateMeta.set(state, fallback);
  return fallback;
}

/** Puts the next customer in the first free place, if there is one. */
function seatCustomer(
  state: CanteenState,
  rng: () => number,
  presetOrders?: Partial<Record<1 | 2, ItemType[][]>>,
): boolean {
  if (state.stage === 3) return false;
  const slot = state.tickets.indexOf(null);
  if (slot === -1) return false;
  const { ticketLifetimeMs } = STAGE_CONFIGS[state.stage];
  const wasEmpty = state.tickets.every((ticket) => ticket === null);
  state.tickets[slot] = {
    id: state.nextTicketId++,
    slot: slot as 0 | 1 | 2,
    order: generateOrder(state.stage, state.stageArrived++, rng, presetOrders),
    tray: [],
    timeLeftMs: ticketLifetimeMs,
    maxTimeMs: ticketLifetimeMs,
  };
  if (wasEmpty) state.selectedTicketSlot = slot as 0 | 1 | 2;
  return true;
}

function letCustomersIn(state: CanteenState, dtMs: number): void {
  if (state.stage === 3) return;
  state.nextArrivalMs = Math.max(0, state.nextArrivalMs - dtMs);
  // Nobody new joins when the ones here are enough.
  if (state.nextArrivalMs > 0 || countActiveTickets(state.tickets) >= state.stageTarget - state.stageServed) return;
  const { rng, presetOrders } = getMeta(state);
  if (seatCustomer(state, rng, presetOrders)) state.nextArrivalMs = STAGE_CONFIGS[state.stage].arrivalEveryMs;
}

/** After serving, whoever has the least patience is next. */
function selectMostHurried(state: CanteenState): void {
  const waiting = state.tickets.filter((ticket) => ticket !== null).sort((a, b) => a.timeLeftMs - b.timeLeftMs);
  state.selectedTicketSlot = waiting[0]?.slot ?? null;
}

function completeCurrentStage(state: CanteenState): CanteenState {
  if (state.isDemo || state.stage >= state.maxStage || state.stage === 3) {
    const reason =
      state.stage === 3
        ? 'You beat the lunch crowd to the last samosa!'
        : state.stage === 2
          ? 'Double-order rush survived! Chai bhaiya nods in respect.'
          : 'First wave served! The queue actually moved.';
    return finishGame(state, 'win', 'win', reason);
  }

  const nextStage = (state.stage + 1) as Stage;
  const meta = getMeta(state);
  return setupStage(state, nextStage, meta.rng, meta.presetOrders);
}

function checkStageWinCondition(state: CanteenState): boolean {
  if (state.stage === 3) {
    return state.boss.playerGrabs >= state.boss.grabsRequired;
  }
  return state.stageServed >= state.stageTarget;
}

export function createInitialState(options: CreateStateOptions = {}): CanteenState {
  const startStage: Stage = options.startStage ?? 1;
  const isDemo = options.isDemo ?? false;
  const maxStage: Stage = options.maxStage ?? 3;
  const rng = options.rng ?? Math.random;

  const state: CanteenState = {
    status: 'playing',
    stage: startStage,
    startStage,
    isDemo,
    maxStage,
    stageTimeLeftMs: 0,
    stageDurationMs: 0,
    stageServed: 0,
    stageTarget: 0,
    stageArrived: 0,
    totalServed: 0,
    totalElapsedMs: 0,
    expiredTickets: 0,
    wrongTrays: 0,
    missedGrabs: 0,
    score: STARTING_SCORE,
    tickets: [null, null, null],
    selectedTicketSlot: null,
    nextArrivalMs: 0,
    stations: createEmptyStations(),
    boss: createIdleBossState(rng),
    nextTicketId: 1,
    lastFeedback: null,
    result: null,
  };

  stateMeta.set(state, {
    rng,
    presetOrders: options.presetOrders,
  });

  setupStage(state, startStage, rng, options.presetOrders);
  return state;
}

export function selectTicket(state: CanteenState, slot: 0 | 1 | 2): CanteenState {
  if (state.status !== 'playing' || state.stage === 3) return state;
  if (state.tickets[slot] === null) return state;
  state.selectedTicketSlot = slot;
  return state;
}

function getSelectedTicket(state: CanteenState): TicketState | null {
  if (state.selectedTicketSlot === null) return null;
  return state.tickets[state.selectedTicketSlot] ?? null;
}

export function getMissingOrderItems(
  order: readonly ItemType[],
  tray: readonly ItemType[],
): ItemType[] {
  const remaining = [...tray];
  const missing: ItemType[] = [];
  for (const item of order) {
    const idx = remaining.indexOf(item);
    if (idx !== -1) {
      remaining.splice(idx, 1);
    } else {
      missing.push(item);
    }
  }
  return missing;
}

export function hasWrongTrayItem(
  order: readonly ItemType[],
  tray: readonly ItemType[],
): boolean {
  const remaining = [...order];
  for (const item of tray) {
    const idx = remaining.indexOf(item);
    if (idx !== -1) {
      remaining.splice(idx, 1);
    } else {
      return true;
    }
  }
  return false;
}

/**
 * Triggers a station (keys Q/W/E/R/A/S/D or tapping the station):
 * - Instant items (biscuit, patties): placed directly onto the currently selected ticket's tray.
 * - Timed items (chai, momos, maggi, cold_coffee, bread_pakora):
 *   - idle -> starts brewing in parallel with other stations.
 *   - brewing -> no-op while cooking.
 *   - ready -> sends item ONLY to the currently selected ticket's tray.
 */
export function useStation(state: CanteenState, item: ItemType): CanteenState {
  if (state.status !== 'playing' || state.stage === 3) return state;

  const station = state.stations[item];

  // Instant station: biscuits
  if (station.durationMs === 0) {
    const ticket = getSelectedTicket(state);
    if (!ticket) {
      return setFeedback(state, 'Pick a ticket first (1-3).', 'info');
    }
    if (ticket.tray.length >= ticket.order.length) {
      return setFeedback(state, 'Tray full! Press Space to serve.', 'info');
    }
    ticket.tray.push(item);
    return setFeedback(state, `Added ${ITEM_LABELS[item]} to ticket #${ticket.slot + 1}.`, 'info');
  }

  // Timed stations: chai / momos
  if (station.status === 'idle') {
    station.status = 'brewing';
    station.elapsedMs = 0;
    return setFeedback(state, `${ITEM_LABELS[item]} started...`, 'info');
  }

  if (station.status === 'brewing') {
    const leftSec = Math.max(0.1, (station.durationMs - station.elapsedMs) / 1000).toFixed(1);
    return setFeedback(state, `${ITEM_LABELS[item]} cooking (${leftSec}s left).`, 'info');
  }

  // status === 'ready': deliver strictly to the currently selected ticket
  const ticket = getSelectedTicket(state);
  if (!ticket) {
    return setFeedback(state, 'Pick a ticket first (1-3) before grabbing!', 'info');
  }
  if (ticket.tray.length >= ticket.order.length) {
    return setFeedback(state, `Ticket #${ticket.slot + 1} tray is full! Press Space to serve.`, 'info');
  }

  ticket.tray.push(item);
  station.status = 'idle';
  station.elapsedMs = 0;
  return setFeedback(state, `Put ${ITEM_LABELS[item]} on ticket #${ticket.slot + 1}.`, 'info');
}

/**
 * Serves the currently selected ticket (stages 1 & 2), or grabs for the samosa (stage 3).
 */
export function serveOrGrab(state: CanteenState): CanteenState {
  if (state.status !== 'playing') return state;

  if (state.stage === 3) {
    return attemptSamosaGrab(state);
  }

  const ticket = getSelectedTicket(state);
  if (!ticket) {
    return setFeedback(state, 'No ticket selected!', 'info');
  }

  if (ticket.tray.length === 0) {
    return setFeedback(state, 'Tray is empty! Add items first.', 'info');
  }

  if (ordersMatch(ticket.order, ticket.tray)) {
    state.stageServed += 1;
    state.totalServed += 1;
    state.tickets[ticket.slot] = null;
    setFeedback(
      state,
      `Served ticket #${ticket.slot + 1}! (${state.stageServed}/${state.stageTarget})`,
      'good',
    );

    if (checkStageWinCondition(state)) {
      return completeCurrentStage(state);
    }

    selectMostHurried(state);
    return state;
  }

  // Wrong order: empties tray, timer keeps running, -75 score
  ticket.tray = [];
  state.wrongTrays += 1;
  state.score = computeScore(state.expiredTickets, state.wrongTrays, state.missedGrabs);
  return setFeedback(state, 'Wrong order! Tray emptied (-75). Timer still ticking!', 'bad');
}

function attemptSamosaGrab(state: CanteenState): CanteenState {
  const boss = state.boss;
  if (boss.waitMs > 0) return state;
  const hit = boss.markerPos >= boss.zoneStart && boss.markerPos <= boss.zoneEnd;

  if (hit) {
    boss.playerGrabs += 1;
    if (checkStageWinCondition(state)) {
      return completeCurrentStage(state);
    }
    boss.waitMs = HIT_WAIT_MS;
    boss.waitingFor = 'hit';
    return setFeedback(
      state,
      `Nice grab! (${boss.playerGrabs}/${boss.grabsRequired})`,
      'good',
    );
  }

  state.missedGrabs += 1;
  boss.waitMs = MISS_WAIT_MS;
  boss.waitingFor = 'miss';
  // Never to 0 here: only the clock ends the fight.
  state.stageTimeLeftMs = Math.max(1, state.stageTimeLeftMs - MISS_COSTS_MS);
  boss.crowdProgress = crowdProgress(state);
  state.score = computeScore(state.expiredTickets, state.wrongTrays, state.missedGrabs);
  return setFeedback(state, 'Missed! The crowd steps closer. (-50)', 'bad');
}

/**
 * Advances simulation time by dtMs milliseconds.
 * Never uses Date.now() or timers; caller supplies delta from Phaser's clock.
 */
export function stepGame(state: CanteenState, rawDtMs: number): CanteenState {
  if (state.status !== 'playing') return state;
  const dtMs = Math.max(0, rawDtMs);
  if (dtMs === 0) return state;

  state.totalElapsedMs += dtMs;
  state.stageTimeLeftMs = Math.max(0, state.stageTimeLeftMs - dtMs);

  // If the win target is already reached at the exact moment time runs out, win takes precedence.
  if (checkStageWinCondition(state)) {
    return completeCurrentStage(state);
  }

  if (state.stage === 3) {
    return stepBoss(state, dtMs);
  }

  // Advance brewing stations in parallel.
  for (const item of ITEM_TYPES) {
    const station = state.stations[item];
    if (station.status === 'brewing') {
      station.elapsedMs += dtMs;
      if (station.elapsedMs >= station.durationMs) {
        station.elapsedMs = station.durationMs;
        station.status = 'ready';
      }
    }
  }

  // Advance ticket timers and expire any that hit 0.
  for (let slot = 0; slot < 3; slot += 1) {
    const ticket = state.tickets[slot];
    if (!ticket) continue;
    ticket.timeLeftMs = Math.max(0, ticket.timeLeftMs - dtMs);
    if (ticket.timeLeftMs === 0) {
      state.tickets[slot] = null;
      state.expiredTickets += 1;
      state.score = computeScore(state.expiredTickets, state.wrongTrays, state.missedGrabs);
      setFeedback(state, `Ticket #${slot + 1} walked out! (-150)`, 'bad');
      // The player picks the next one, so food in their hand never goes to somebody else.
      if (state.selectedTicketSlot === slot) {
        state.selectedTicketSlot = null;
      }
    }
  }

  if (state.expiredTickets >= MAX_EXPIRED_TICKETS) {
    return finishGame(
      state,
      'lose',
      'rush',
      'Three hungry students walked out. The canteen reviews are brutal.',
    );
  }

  letCustomersIn(state, dtMs);

  if (state.stageTimeLeftMs <= 0) {
    // Win check already ran above; double-check for safety.
    if (checkStageWinCondition(state)) {
      return completeCurrentStage(state);
    }
    return finishGame(
      state,
      'lose',
      'rush',
      `Lunch rush ended! You only served ${state.stageServed}/${state.stageTarget} trays.`,
    );
  }

  return state;
}

const crowdProgress = ({ stageTimeLeftMs, stageDurationMs }: CanteenState): number =>
  Math.min(1, 1 - stageTimeLeftMs / stageDurationMs);

/** The marker starts again from the left, with a new green zone. */
function startBossRound(state: CanteenState): void {
  const { boss } = state;
  Object.assign(boss, createBossZone(boss.playerGrabs, getMeta(state).rng), { markerPos: 0, markerDir: 1 });
}

function stepBoss(state: CanteenState, dtMs: number): CanteenState {
  const boss = state.boss;
  const waited = Math.min(boss.waitMs, dtMs);
  boss.waitMs -= waited;
  if (boss.waitingFor && boss.waitMs === 0) {
    if (boss.waitingFor === 'hit') startBossRound(state);
    boss.waitingFor = null;
  }
  const dtSec = (dtMs - waited) / 1000;

  // Slide marker back and forth cleanly across [0, 1].
  let pos = boss.markerPos + boss.markerDir * boss.speed * dtSec;
  let dir = boss.markerDir;
  while (pos > 1 || pos < 0) {
    if (pos > 1) {
      pos = 2 - pos;
      dir = -1;
    } else if (pos < 0) {
      pos = -pos;
      dir = 1;
    }
  }
  boss.markerPos = pos;
  boss.markerDir = dir;

  boss.crowdProgress = crowdProgress(state);

  if (state.stageTimeLeftMs <= 0) {
    if (checkStageWinCondition(state)) {
      return completeCurrentStage(state);
    }
    return finishGame(
      state,
      'lose',
      'samosa',
      'The crowd grabbed the last samosa right in front of you.',
    );
  }

  return state;
}
