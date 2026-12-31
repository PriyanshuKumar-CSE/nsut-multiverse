import { describe, it, expect } from 'vitest';
import {
  BOSS_GRABS_REQUIRED,
  BOSS_START_WAIT_MS,
  EXPIRED_TICKET_PENALTY,
  HIT_WAIT_MS,
  ITEM_LABELS,
  ITEM_SHORT_KEYS,
  ITEM_TYPES,
  MAX_EXPIRED_TICKETS,
  MISSED_GRAB_PENALTY,
  MISS_COSTS_MS,
  MISS_WAIT_MS,
  STAGE_3_DURATION_MS,
  STAGE_CONFIGS,
  STARTING_SCORE,
  STATION_DURATION_MS,
  TITLES,
  WRONG_TRAY_PENALTY,
  clampScore,
  computeScore,
  createInitialState,
  getMissingOrderItems,
  hasWrongTrayItem,
  ordersMatch,
  selectTicket,
  serveOrGrab,
  stepGame,
  useStation,
  type CanteenState,
} from './logic';

/** Lets the third customer in, for tests that need a full counter. */
function fillCounter(state: CanteenState): CanteenState {
  stepGame(state, state.nextArrivalMs);
  return state;
}

function fixedRng(value = 0.5): () => number {
  return () => value;
}

/** Helper to prepare and serve a specific order on the given ticket slot in stages 1 & 2. */
function fulfillTicket(state: CanteenState, slot: 0 | 1 | 2): void {
  const ticket = state.tickets[slot];
  if (!ticket) throw new Error(`No ticket in slot ${slot}`);
  selectTicket(state, slot);

  for (const item of ticket.order) {
    const station = state.stations[item];
    if (station.durationMs === 0) {
      useStation(state, item);
    } else {
      if (station.status === 'idle') {
        useStation(state, item);
      }
      if (state.stations[item].status === 'brewing') {
        const remaining = state.stations[item].durationMs - state.stations[item].elapsedMs;
        stepGame(state, remaining);
      }
      selectTicket(state, slot);
      useStation(state, item);
    }
  }

  selectTicket(state, slot);
  serveOrGrab(state);
}

/** Serves whoever is there until this many trays have gone out in this stage, waiting for customers as needed. */
function serveTrays(state: CanteenState, target: number): void {
  const { stage } = state;
  while (state.stage === stage && state.status === 'playing' && state.stageServed < target) {
    const [next] = state.tickets.filter((ticket) => ticket !== null).sort((a, b) => a.timeLeftMs - b.timeLeftMs);
    if (next) fulfillTicket(state, next.slot);
    else stepGame(state, 20);
  }
}

/** Waits until a press counts. */
function waitForMarker(state: CanteenState): void {
  while (state.boss.waitMs > 0) stepGame(state, 20);
}

/** Waits for the marker to reach the green zone, then grabs. */
function hitBossGrab(state: CanteenState): void {
  waitForMarker(state);
  while (state.boss.markerPos < state.boss.zoneStart || state.boss.markerPos > state.boss.zoneEnd) stepGame(state, 20);
  serveOrGrab(state);
}

describe('canteen logic', () => {
  it('wins a perfect 3-stage run with score 1000, in 100 to 150 seconds', () => {
    for (const roll of [0.1, 0.5, 0.9]) {
      const state = createInitialState({ rng: fixedRng(roll) });
      expect(state.stageTarget).toBe(9);
      serveTrays(state, 9);
      expect(state).toMatchObject({ status: 'playing', stage: 2, stageServed: 0, stageTarget: 8 });
      serveTrays(state, 8);
      expect(state).toMatchObject({ status: 'playing', stage: 3, stageDurationMs: STAGE_3_DURATION_MS });
      for (let grab = 1; grab <= BOSS_GRABS_REQUIRED; grab += 1) {
        expect(state.status).toBe('playing');
        hitBossGrab(state);
        expect(state.boss.playerGrabs).toBe(grab);
      }
      expect(state.result).toMatchObject({ outcome: 'win', score: STARTING_SCORE, titleId: 'win' });
      expect(TITLES[state.result!.titleId]).toBe('Samosa Supremacy');
      expect(state.totalElapsedMs).toBeGreaterThan(100_000);
      expect(state.totalElapsedMs).toBeLessThan(150_000);
    }
  });

  it('loses in stage 1 when doing nothing (3 expired tickets)', () => {
    const state = createInitialState({ rng: fixedRng(0.2) });
    for (let ms = 0; ms < 35_000; ms += 20) stepGame(state, 20);

    expect(state.status).toBe('lost');
    expect(state.expiredTickets).toBe(MAX_EXPIRED_TICKETS);
    expect(state.result?.outcome).toBe('lose');
    expect(state.result?.titleId).toBe('rush');
    expect(state.result?.score).toBe(STARTING_SCORE - 3 * EXPIRED_TICKET_PENALTY);
  });

  it('loses in stage 2 when doing nothing', () => {
    const state = createInitialState({ startStage: 2, rng: fixedRng(0.2) });
    for (let ms = 0; ms < 50_000; ms += 20) stepGame(state, 20);

    expect(state.status).toBe('lost');
    expect(state.expiredTickets).toBe(MAX_EXPIRED_TICKETS);
    expect(state.result?.titleId).toBe('rush');
  });

  it('loses in stage 3 when doing nothing, exactly when the crowd arrives', () => {
    const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
    stepGame(state, STAGE_3_DURATION_MS - 1);
    expect(state.status).toBe('playing');
    expect(state.boss.crowdProgress).toBeCloseTo(1, 3);
    stepGame(state, 1);
    expect(state.result).toMatchObject({ outcome: 'lose', titleId: 'samosa' });
    expect(TITLES[state.result!.titleId]).toBe('Bro Came Late');
  });

  describe('stage pass and fail limits', () => {
    it.each([1, 2] as const)('stage %i ends on its last tray, and not on the one before', (stage) => {
      const state = createInitialState({ startStage: stage, rng: fixedRng(0.5) });
      const { targetServed } = STAGE_CONFIGS[stage];
      serveTrays(state, targetServed - 1);
      expect(state).toMatchObject({ stage, status: 'playing', stageServed: targetServed - 1 });
      serveTrays(state, targetServed);
      expect(state).toMatchObject({ stage: stage + 1, status: 'playing' });
    });

    it.each([1, 2] as const)('stage %i is lost when time runs out one tray short', (stage) => {
      const state = createInitialState({ startStage: stage, rng: fixedRng(0.5) });
      const { targetServed } = STAGE_CONFIGS[stage];
      serveTrays(state, targetServed - 1);
      state.tickets = [null, null, null];
      state.nextArrivalMs = Infinity;
      stepGame(state, state.stageTimeLeftMs - 1);
      expect(state.status).toBe('playing');
      stepGame(state, 1);
      expect(state.result).toMatchObject({ outcome: 'lose', titleId: 'rush' });
      expect(state.result?.reason).toContain(`${targetServed - 1}/${targetServed}`);
    });

    it.each([1, 2] as const)('stage %i is lost on the third customer who walks out, and not on the second', (stage) => {
      const state = createInitialState({ startStage: stage, rng: fixedRng(0.1) });
      const { ticketLifetimeMs, arrivalEveryMs } = STAGE_CONFIGS[stage];
      stepGame(state, arrivalEveryMs); // the third one comes in
      stepGame(state, ticketLifetimeMs - arrivalEveryMs);
      expect(state).toMatchObject({ status: 'playing', expiredTickets: 2, score: STARTING_SCORE - 2 * EXPIRED_TICKET_PENALTY });
      stepGame(state, arrivalEveryMs - 1);
      expect(state.status).toBe('playing');
      stepGame(state, 1);
      expect(state).toMatchObject({ status: 'lost', expiredTickets: MAX_EXPIRED_TICKETS });
      expect(state.result?.titleId).toBe('rush');
    });

    it('stage 1 can still be won after two customers walk out', () => {
      const state = createInitialState({ rng: fixedRng(0.1) });
      stepGame(state, STAGE_CONFIGS[1].ticketLifetimeMs);
      expect(state.expiredTickets).toBe(2);
      state.stageTimeLeftMs = Infinity;
      serveTrays(state, STAGE_CONFIGS[1].targetServed);
      expect(state).toMatchObject({ stage: 2, status: 'playing', expiredTickets: 2 });
    });

    it('stage 2 accepts items in any order', () => {
      expect(ordersMatch(['chai', 'momos'], ['momos', 'chai'])).toBe(true);
      expect(ordersMatch(['chai', 'momos'], ['chai', 'biscuit'])).toBe(false);
      expect(ordersMatch(['chai', 'momos'], ['chai'])).toBe(false);

      const state = createInitialState({
        startStage: 2,
        rng: fixedRng(0.5),
        presetOrders: {
          2: [
            ['chai', 'momos'],
            ['biscuit', 'chai'],
            ['momos', 'biscuit'],
            ['biscuit', 'biscuit'],
          ],
        },
      });

      // Fulfill ticket 0 in REVERSE order (momos then chai)
      selectTicket(state, 0);
      useStation(state, 'chai'); // 3 s
      useStation(state, 'momos'); // 5 s (parallel!)
      stepGame(state, 5000);
      useStation(state, 'momos');
      useStation(state, 'chai');
      serveOrGrab(state);

      expect(state.stageServed).toBe(1);
      expect(state.wrongTrays).toBe(0);

    });

    it('stage 2 wrong order empties tray, costs 75, and keeps timer running', () => {
      const state = createInitialState({
        startStage: 2,
        rng: fixedRng(0.5),
        presetOrders: {
          2: [
            ['chai', 'momos'],
            ['biscuit', 'chai'],
            ['momos', 'biscuit'],
          ],
        },
      });

      const beforeTime = state.tickets[0]!.timeLeftMs;
      selectTicket(state, 0);
      useStation(state, 'biscuit'); // wrong item for ticket 0
      stepGame(state, 1000);
      serveOrGrab(state);

      expect(state.wrongTrays).toBe(1);
      expect(state.score).toBe(STARTING_SCORE - WRONG_TRAY_PENALTY);
      expect(state.tickets[0]!.tray).toEqual([]);
      expect(state.tickets[0]!.timeLeftMs).toBe(beforeTime - 1000);

      // Timer keeps ticking afterwards
      stepGame(state, 2000);
      expect(state.tickets[0]!.timeLeftMs).toBe(beforeTime - 3000);
    });

    it('a tray that is only half full stays as it is, so a second press on Serve costs nothing', () => {
      const state = createInitialState({ startStage: 2, presetOrders: { 2: [['biscuit', 'patties'], ['patties', 'chai']] } });
      selectTicket(state, 1);
      useStation(state, 'patties');
      selectTicket(state, 0);
      useStation(state, 'biscuit');
      useStation(state, 'patties');
      serveOrGrab(state);
      expect(state).toMatchObject({ stageServed: 1, selectedTicketSlot: 1 });
      serveOrGrab(state);
      expect(state).toMatchObject({ stageServed: 1, wrongTrays: 0, score: STARTING_SCORE });
      expect(state.tickets[1]?.tray).toEqual(['patties']);
    });

    it('stage 3 counts both edges of the green zone, and nothing past them', () => {
      const edges = [['zoneStart', 0, true], ['zoneEnd', 0, true], ['zoneStart', -0.001, false], ['zoneEnd', 0.001, false]] as const;
      for (const [edge, past, isHit] of edges) {
        const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
        waitForMarker(state);
        state.boss.markerPos = state.boss[edge] + past;
        serveOrGrab(state);
        expect(state.boss.playerGrabs).toBe(isHit ? 1 : 0);
        expect(state.score).toBe(STARTING_SCORE - (isHit ? 0 : MISSED_GRAB_PENALTY));
      }
    });

    it('stage 3 gets faster and tighter with every grab', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let grab = 1; grab < BOSS_GRABS_REQUIRED; grab += 1) {
        const { speed, zoneStart, zoneEnd } = state.boss;
        hitBossGrab(state);
        waitForMarker(state);
        expect(state.boss.speed).toBeGreaterThan(speed);
        expect(state.boss.zoneEnd - state.boss.zoneStart).toBeLessThan(zoneEnd - zoneStart);
      }
    });

    it('stage 3 is lost one grab short', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let grab = 1; grab < BOSS_GRABS_REQUIRED; grab += 1) hitBossGrab(state);
      expect(state.boss.playerGrabs).toBe(BOSS_GRABS_REQUIRED - 1);
      stepGame(state, state.stageTimeLeftMs);
      expect(state.result).toMatchObject({ outcome: 'lose', titleId: 'samosa' });
    });
  });

  describe('the samosa fight is not for button mashers', () => {
    it('ignores presses before the marker starts, so an extra Space from stage 2 costs nothing', () => {
      const state = createInitialState({ startStage: 3, rng: fixedRng(0.5) });
      stepGame(state, BOSS_START_WAIT_MS - 1);
      serveOrGrab(state);
      expect(state).toMatchObject({ missedGrabs: 0, score: STARTING_SCORE });
      expect(state.boss.markerPos).toBe(0);
      stepGame(state, 1);
      serveOrGrab(state);
      expect(state.missedGrabs).toBe(1);
    });

    it('freezes the marker after a miss, and the crowd steps closer', () => {
      const state = createInitialState({ startStage: 3, rng: fixedRng(0.5) });
      waitForMarker(state);
      const left = state.stageTimeLeftMs;
      serveOrGrab(state);
      expect(state.stageTimeLeftMs).toBe(left - MISS_COSTS_MS);
      const { markerPos } = state.boss;
      stepGame(state, MISS_WAIT_MS - 1);
      serveOrGrab(state);
      expect(state.missedGrabs).toBe(1);
      expect(state.boss.markerPos).toBe(markerPos);
      stepGame(state, 101);
      expect(state.boss.markerPos).toBeGreaterThan(markerPos);
    });

    it('waits after a hit, then starts the next round from the left', () => {
      const state = createInitialState({ startStage: 3, rng: fixedRng(0.5) });
      hitBossGrab(state);
      stepGame(state, HIT_WAIT_MS - 1);
      serveOrGrab(state);
      expect(state.boss.playerGrabs).toBe(1);
      stepGame(state, 1);
      expect(state.boss.markerPos).toBe(0);
    });

    it('beats a player who presses ten times a second, wherever the green zones are', () => {
      for (let roll = 0; roll < 1; roll += 0.05) {
        const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(roll) });
        while (state.status === 'playing') {
          stepGame(state, 100);
          serveOrGrab(state);
        }
        expect(state.status).toBe('lost');
      }
    });
  });

  describe('customers', () => {
    it('come one at a time, and wait outside while the counter is full', () => {
      const state = createInitialState({ rng: fixedRng(0.5) });
      const there = () => state.tickets.filter((ticket) => ticket !== null).length;
      const { arrivalEveryMs, startWith } = STAGE_CONFIGS[1];
      expect(there()).toBe(startWith);
      stepGame(state, arrivalEveryMs - 1);
      expect(there()).toBe(startWith);
      stepGame(state, 1);
      expect(there()).toBe(3);
      stepGame(state, arrivalEveryMs * 2);
      expect(there()).toBe(3);
      const { id } = state.tickets[0]!;
      fulfillTicket(state, 0);
      stepGame(state, 1);
      expect(state.tickets[0]?.id).toBeGreaterThan(id);
    });

    it('never get chosen for the player when the chosen one walks out', () => {
      const state = createInitialState({ rng: fixedRng(0.5), presetOrders: { 1: [['chai'], ['biscuit'], ['biscuit']] } });
      selectTicket(state, 0);
      stepGame(state, STAGE_CONFIGS[1].arrivalEveryMs);
      state.tickets[0]!.timeLeftMs = 1;
      stepGame(state, 1);
      expect(state.selectedTicketSlot).toBeNull();
      useStation(state, 'biscuit');
      expect(state.tickets.flatMap((ticket) => ticket?.tray ?? [])).toEqual([]);
      expect(state.wrongTrays).toBe(0);
    });

    it('never get chosen for the player when the only one walks out, whether the next is already there or comes later', () => {
      for (const nextArrivalMs of [1, 500]) {
        const state = createInitialState({ rng: fixedRng(0.5), presetOrders: { 1: [['chai'], ['chai'], ['biscuit']] } });
        state.tickets[1] = null;
        state.tickets[0]!.timeLeftMs = 1;
        state.nextArrivalMs = nextArrivalMs;
        stepGame(state, 1);
        stepGame(state, 500);
        const newcomer = state.tickets.find((ticket) => ticket !== null);
        expect(newcomer?.order).toEqual(['biscuit']);
        useStation(state, 'biscuit');
        expect(newcomer?.tray).toEqual([]);
        selectTicket(state, newcomer!.slot);
        useStation(state, 'biscuit');
        expect(newcomer?.tray).toEqual(['biscuit']);
      }
    });

    it('are chosen for the player when they come to a counter where everybody was served', () => {
      const state = createInitialState({ rng: fixedRng(0.5) });
      state.tickets[1] = null;
      fulfillTicket(state, 0);
      expect(state.selectedTicketSlot).toBeNull();
      stepGame(state, state.nextArrivalMs);
      expect(state.selectedTicketSlot).toBe(0);
    });

    it('never order the same thing twice', () => {
      let roll = 0;
      const state = createInitialState({ startStage: 2, rng: () => (roll = (roll + 0.137) % 1) });
      serveTrays(state, 4);
      for (const ticket of state.tickets) if (ticket) expect(new Set(ticket.order).size).toBe(2);
    });
  });

  describe('simultaneous win and timeout', () => {
    it('counts serving the final tray as time runs out as a win', () => {
      const state = createInitialState({ maxStage: 1, rng: fixedRng(0.5) });
      serveTrays(state, STAGE_CONFIGS[1].targetServed - 1);
      state.tickets = [{ id: 99, slot: 0, order: ['biscuit'], tray: ['biscuit'], timeLeftMs: Infinity, maxTimeMs: Infinity }, null, null];
      selectTicket(state, 0);
      stepGame(state, state.stageTimeLeftMs - 1);
      serveOrGrab(state);
      stepGame(state, 1);
      expect(state.result?.outcome).toBe('win');
    });

    it('counts winning the final samosa grab at the exact end of stage 3 as a win', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let i = 0; i < BOSS_GRABS_REQUIRED - 1; i += 1) {
        hitBossGrab(state);
      }
      waitForMarker(state);

      stepGame(state, state.stageTimeLeftMs - 1);
      state.boss.markerPos = state.boss.zoneStart;
      serveOrGrab(state);
      stepGame(state, 1);

      expect(state.status).toBe('won');
      expect(state.result?.outcome).toBe('win');
      expect(state.result?.titleId).toBe('win');
    });
  });

  describe('stations and ticket switching safety', () => {
    it('runs chai (3 s), momos (5 s), and biscuit (instant) in parallel', () => {
      const state = createInitialState({
        startStage: 2,
        presetOrders: {
          2: [
            ['chai', 'momos'],
            ['biscuit', 'biscuit'],
            ['chai', 'biscuit'],
          ],
        },
      });

      useStation(state, 'chai');
      useStation(state, 'momos');
      expect(state.stations.chai.status).toBe('brewing');
      expect(state.stations.momos.status).toBe('brewing');

      // Biscuit is instant and doesn't interrupt brewing stations
      selectTicket(state, 1);
      useStation(state, 'biscuit');
      expect(state.tickets[1]!.tray).toEqual(['biscuit']);
      expect(state.stations.chai.status).toBe('brewing');
      expect(state.stations.momos.status).toBe('brewing');

      stepGame(state, STATION_DURATION_MS.chai);
      expect(state.stations.chai.status).toBe('ready');
      expect(state.stations.momos.status).toBe('brewing');
      expect(state.stations.momos.elapsedMs).toBe(STATION_DURATION_MS.chai);

      stepGame(state, STATION_DURATION_MS.momos - STATION_DURATION_MS.chai);
      expect(state.stations.momos.status).toBe('ready');
    });

    it('switching tickets never sends food to the wrong tray', () => {
      const state = fillCounter(createInitialState({
        presetOrders: {
          1: [['chai'], ['momos'], ['chai']],
        },
      }));

      // Start brewing chai while ticket #1 (slot 0) is selected
      selectTicket(state, 0);
      useStation(state, 'chai');

      // Switch to ticket #3 (slot 2) mid-brew
      selectTicket(state, 2);
      stepGame(state, STATION_DURATION_MS.chai);

      // Ready chai must NOT auto-drop onto ticket #1 or ticket #3
      expect(state.stations.chai.status).toBe('ready');
      expect(state.tickets[0]!.tray).toEqual([]);
      expect(state.tickets[1]!.tray).toEqual([]);
      expect(state.tickets[2]!.tray).toEqual([]);

      // Collecting while ticket #3 is selected puts chai ONLY on ticket #3
      useStation(state, 'chai');
      expect(state.tickets[0]!.tray).toEqual([]);
      expect(state.tickets[1]!.tray).toEqual([]);
      expect(state.tickets[2]!.tray).toEqual(['chai']);
      expect(state.stations.chai.status).toBe('idle');
    });

    it('does not steal or redirect ready food when selected ticket tray is full', () => {
      const state = createInitialState({
        presetOrders: {
          1: [['biscuit'], ['chai'], ['momos']],
        },
      });

      selectTicket(state, 0);
      useStation(state, 'biscuit'); // ticket 0 tray is now full (1/1)
      useStation(state, 'chai');
      stepGame(state, STATION_DURATION_MS.chai);

      // Try collecting chai while full ticket 0 is selected
      useStation(state, 'chai');
      expect(state.tickets[0]!.tray).toEqual(['biscuit']);
      expect(state.tickets[1]!.tray).toEqual([]);
      expect(state.stations.chai.status).toBe('ready');

      // Switching to ticket 1 delivers it cleanly there
      selectTicket(state, 1);
      useStation(state, 'chai');
      expect(state.tickets[1]!.tray).toEqual(['chai']);
      expect(state.stations.chai.status).toBe('idle');
    });

    it('clears selection safely when selected ticket expires without spilling food', () => {
      const state = createInitialState({
        presetOrders: {
          1: [['chai'], ['momos'], ['biscuit']],
        },
      });

      selectTicket(state, 0);
      useStation(state, 'chai');
      stepGame(state, STAGE_CONFIGS[1].ticketLifetimeMs);

      expect(state.selectedTicketSlot).toBeNull();
      expect(state.tickets[0]).not.toMatchObject({ order: ['chai'] });
      expect(state.stations.chai.status).toBe('ready');
      expect(state.tickets.flatMap((ticket) => ticket?.tray ?? [])).toEqual([]);
    });

    it('ignores pressing Serve on an empty tray without penalizing score', () => {
      const state = createInitialState();
      serveOrGrab(state);
      expect(state.wrongTrays).toBe(0);
      expect(state.score).toBe(STARTING_SCORE);
    });
  });

  describe('score clamping and clean restarts', () => {
    it('always keeps score between 0 and 1000', () => {
      expect(clampScore(1500)).toBe(1000);
      expect(clampScore(-400)).toBe(0);
      expect(clampScore(Number.NaN)).toBe(0);
      expect(computeScore(10, 10, 10)).toBe(0);
      expect(computeScore(0, 0, 0)).toBe(1000);

      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let i = 0; i < 30; i += 1) {
        waitForMarker(state);
        state.boss.markerPos = 0;
        state.stageTimeLeftMs = STAGE_3_DURATION_MS;
        serveOrGrab(state);
      }
      expect(state.score).toBe(0);
      stepGame(state, STAGE_3_DURATION_MS);
      expect(state.result?.score).toBe(0);
    });

    it('restarts cleanly ten times in a row', () => {
      const snapshots: Array<{ stage: number; score: number; served: number; time: number }> = [];
      for (let run = 0; run < 10; run += 1) {
        const state = createInitialState({ maxStage: 1, rng: fixedRng(0.5) });
        snapshots.push({
          stage: state.stage,
          score: state.score,
          served: state.stageServed,
          time: state.stageTimeLeftMs,
        });
        // Play to win or lose
        if (run % 2 === 0) {
          serveTrays(state, STAGE_CONFIGS[1].targetServed);
          expect(state.status).toBe('won');
        } else {
          for (let ms = 0; ms < 45_000; ms += 20) stepGame(state, 20);
          expect(state.status).toBe('lost');
        }
      }

      for (const s of snapshots) {
        expect(s).toEqual({
          stage: 1,
          score: 1000,
          served: 0,
          time: STAGE_CONFIGS[1].durationMs,
        });
      }
    });
  });

  it('supports demo mode on stage 3 only', () => {
    const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
    expect(state.stage).toBe(3);
    expect(state.isDemo).toBe(true);
    expect(state.stageDurationMs).toBe(STAGE_3_DURATION_MS);
    for (let i = 0; i < BOSS_GRABS_REQUIRED; i += 1) {
      hitBossGrab(state);
    }
    expect(state.status).toBe('won');
    expect(state.result?.outcome).toBe('win');
  });

  it('uses all 7 menu items with exact cook times, labels, and keys', () => {
    expect(ITEM_TYPES).toEqual([
      'chai',
      'momos',
      'biscuit',
      'maggi',
      'cold_coffee',
      'patties',
      'bread_pakora',
    ]);
    expect(STATION_DURATION_MS).toEqual({
      chai: 3000,
      momos: 5000,
      biscuit: 0,
      maggi: 4000,
      cold_coffee: 3000,
      patties: 0,
      bread_pakora: 4000,
    });
    expect(ITEM_SHORT_KEYS).toEqual({
      chai: 'Q',
      momos: 'W',
      biscuit: 'E',
      maggi: 'R',
      cold_coffee: 'A',
      patties: 'S',
      bread_pakora: 'D',
    });
    expect(ITEM_LABELS).toEqual({
      chai: 'Chai',
      momos: 'Momos',
      biscuit: 'Biscuit',
      maggi: 'Maggi',
      cold_coffee: 'Cold Coffee',
      patties: 'Patties',
      bread_pakora: 'Bread Pakora',
    });
  });

  it('cooks all 5 timed stations in parallel with exact durations while instant items add immediately', () => {
    const state = fillCounter(createInitialState({
      startStage: 2,
      presetOrders: {
        2: [
          ['maggi', 'cold_coffee'],
          ['biscuit', 'patties'],
          ['bread_pakora', 'momos'],
          ['chai', 'patties'],
        ],
      },
    }));

    // Start all 5 timed stations simultaneously
    useStation(state, 'chai'); // 3000
    useStation(state, 'cold_coffee'); // 3000
    useStation(state, 'maggi'); // 4000
    useStation(state, 'bread_pakora'); // 4000
    useStation(state, 'momos'); // 5000

    for (const timed of ['chai', 'cold_coffee', 'maggi', 'bread_pakora', 'momos'] as const) {
      expect(state.stations[timed].status).toBe('brewing');
    }

    // Both instant items deliver immediately without interrupting any brewing station
    selectTicket(state, 1);
    useStation(state, 'biscuit');
    useStation(state, 'patties');
    expect(state.tickets[1]!.tray).toEqual(['biscuit', 'patties']);
    // Tray full -> extra patties tap does not alter tray
    useStation(state, 'patties');
    expect(state.tickets[1]!.tray).toEqual(['biscuit', 'patties']);
    for (const timed of ['chai', 'cold_coffee', 'maggi', 'bread_pakora', 'momos'] as const) {
      expect(state.stations[timed].status).toBe('brewing');
    }

    // At 2999 ms nothing is ready yet
    stepGame(state, 2999);
    for (const timed of ['chai', 'cold_coffee', 'maggi', 'bread_pakora', 'momos'] as const) {
      expect(state.stations[timed].status).toBe('brewing');
    }

    // At 3000 ms chai & cold_coffee finish
    stepGame(state, 1);
    expect(state.stations.chai.status).toBe('ready');
    expect(state.stations.cold_coffee.status).toBe('ready');
    expect(state.stations.maggi.status).toBe('brewing');
    expect(state.stations.bread_pakora.status).toBe('brewing');
    expect(state.stations.momos.status).toBe('brewing');

    // At 3999 ms maggi & bread_pakora are still brewing
    stepGame(state, 999);
    expect(state.stations.maggi.status).toBe('brewing');
    expect(state.stations.bread_pakora.status).toBe('brewing');

    // At 4000 ms maggi & bread_pakora finish
    stepGame(state, 1);
    expect(state.stations.maggi.status).toBe('ready');
    expect(state.stations.bread_pakora.status).toBe('ready');
    expect(state.stations.momos.status).toBe('brewing');

    // At 4999 ms momos is still brewing
    stepGame(state, 999);
    expect(state.stations.momos.status).toBe('brewing');

    // At 5000 ms momos finishes; nothing auto-dropped onto any tray
    stepGame(state, 1);
    expect(state.stations.momos.status).toBe('ready');
    expect(state.tickets[0]!.tray).toEqual([]);
    expect(state.tickets[2]!.tray).toEqual([]);
  });

  it('never auto-drops new timed items onto the wrong tray after switching tickets', () => {
    const state = fillCounter(createInitialState({
      presetOrders: {
        1: [['maggi'], ['cold_coffee'], ['bread_pakora']],
      },
    }));

    selectTicket(state, 0);
    useStation(state, 'maggi');
    useStation(state, 'bread_pakora');
    selectTicket(state, 2);
    stepGame(state, 4000);

    expect(state.stations.maggi.status).toBe('ready');
    expect(state.stations.bread_pakora.status).toBe('ready');
    expect(state.tickets[0]!.tray).toEqual([]);
    expect(state.tickets[1]!.tray).toEqual([]);
    expect(state.tickets[2]!.tray).toEqual([]);

    // Collecting bread_pakora goes ONLY to selected ticket #3
    useStation(state, 'bread_pakora');
    expect(state.tickets[2]!.tray).toEqual(['bread_pakora']);
    expect(state.tickets[0]!.tray).toEqual([]);
    expect(state.stations.bread_pakora.status).toBe('idle');
    expect(state.stations.maggi.status).toBe('ready');
  });

  it('computes missing items and wrong tray flags accurately for 1- and 2-item orders', () => {
    expect(getMissingOrderItems(['maggi'], [])).toEqual(['maggi']);
    expect(getMissingOrderItems(['maggi'], ['maggi'])).toEqual([]);
    expect(getMissingOrderItems(['maggi', 'maggi'], ['maggi'])).toEqual(['maggi']);
    expect(getMissingOrderItems(['cold_coffee', 'patties'], ['patties'])).toEqual(['cold_coffee']);

    expect(hasWrongTrayItem(['maggi', 'patties'], ['patties'])).toBe(false);
    expect(hasWrongTrayItem(['maggi', 'patties'], ['patties', 'maggi'])).toBe(false);
    expect(hasWrongTrayItem(['maggi', 'patties'], ['chai'])).toBe(true);
    expect(hasWrongTrayItem(['maggi'], ['maggi', 'patties'])).toBe(true);
  });

  it('generates valid Stage 1 single-item tickets from the 7-item menu', () => {
    const state = fillCounter(createInitialState({ maxStage: 1, rng: fixedRng(0.5) }));
    expect(state.stage).toBe(1);
    for (const ticket of state.tickets) {
      expect(ticket).not.toBeNull();
      expect(ticket!.order).toHaveLength(1);
      expect(ITEM_TYPES).toContain(ticket!.order[0]);
    }
    const items = state.tickets.map((t) => t!.order[0]);
    expect(new Set(items).size).toBe(3);
  });
});
