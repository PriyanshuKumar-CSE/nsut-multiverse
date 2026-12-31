import { describe, it, expect } from 'vitest';
import {
  BOSS_GRABS_REQUIRED,
  EXPIRED_TICKET_PENALTY,
  ITEM_LABELS,
  ITEM_SHORT_KEYS,
  ITEM_TYPES,
  MAX_EXPIRED_TICKETS,
  MISSED_GRAB_PENALTY,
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

/** Advances stage 3 marker until it sits inside the green zone, then grabs. */
function hitBossGrab(state: CanteenState): void {
  let guard = 0;
  while (
    (state.boss.markerPos < state.boss.zoneStart || state.boss.markerPos > state.boss.zoneEnd) &&
    guard < 500
  ) {
    stepGame(state, 20);
    guard += 1;
  }
  expect(state.boss.markerPos).toBeGreaterThanOrEqual(state.boss.zoneStart);
  expect(state.boss.markerPos).toBeLessThanOrEqual(state.boss.zoneEnd);
  serveOrGrab(state);
}

describe('canteen logic', () => {
  it('wins a perfect 3-stage run with score 1000 and title win', () => {
    const state = createInitialState({
      rng: fixedRng(0.5),
      presetOrders: {
        1: [['chai'], ['momos'], ['biscuit']],
        2: [
          ['chai', 'biscuit'],
          ['momos', 'chai'],
          ['biscuit', 'biscuit'],
          ['momos', 'biscuit'],
        ],
      },
    });

    // Stage 1: serve 3 single-item trays
    expect(state.stage).toBe(1);
    fulfillTicket(state, 0);
    fulfillTicket(state, 1);
    fulfillTicket(state, 2);

    // Automatically advances to Stage 2
    expect(state.status).toBe('playing');
    expect(state.stage).toBe(2);
    expect(state.stageServed).toBe(0);
    expect(state.stageTarget).toBe(4);

    // Stage 2: serve 4 two-item trays
    fulfillTicket(state, 0);
    fulfillTicket(state, 1);
    fulfillTicket(state, 2);
    // Refill landed in the first cleared slot (0)
    fulfillTicket(state, 0);

    // Automatically advances to Stage 3 (boss)
    expect(state.status).toBe('playing');
    expect(state.stage).toBe(3);

    // Stage 3: grab the samosa 5 times
    expect(state.stageDurationMs).toBe(STAGE_3_DURATION_MS);
    expect(state.boss.grabsRequired).toBe(5);
    for (let grab = 1; grab < BOSS_GRABS_REQUIRED; grab += 1) {
      hitBossGrab(state);
      expect(state.boss.playerGrabs).toBe(grab);
      expect(state.status).toBe('playing');
    }
    hitBossGrab(state);

    expect(state.status).toBe('won');
    expect(state.result).not.toBeNull();
    expect(state.result?.outcome).toBe('win');
    expect(state.result?.score).toBe(STARTING_SCORE);
    expect(state.result?.titleId).toBe('win');
    expect(TITLES[state.result!.titleId]).toBe('Samosa Supremacy');
  });

  it('loses in stage 1 when doing nothing (3 expired tickets)', () => {
    const state = createInitialState({ rng: fixedRng(0.2) });
    stepGame(state, 35_000);

    expect(state.status).toBe('lost');
    expect(state.expiredTickets).toBe(MAX_EXPIRED_TICKETS);
    expect(state.result?.outcome).toBe('lose');
    expect(state.result?.titleId).toBe('rush');
    expect(state.result?.score).toBe(STARTING_SCORE - 3 * EXPIRED_TICKET_PENALTY);
  });

  it('loses in stage 2 when doing nothing', () => {
    const state = createInitialState({ startStage: 2, rng: fixedRng(0.2) });
    stepGame(state, 40_000);

    expect(state.status).toBe('lost');
    expect(state.expiredTickets).toBe(MAX_EXPIRED_TICKETS);
    expect(state.result?.titleId).toBe('rush');
  });

  it('loses in stage 3 when doing nothing (crowd grabs the samosa at 45 s)', () => {
    const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
    expect(STAGE_3_DURATION_MS).toBe(45_000);
    // At 25 s (old limit) the fight is still going and crowd is ~56% full.
    stepGame(state, 25_000);
    expect(state.status).toBe('playing');
    expect(state.boss.crowdProgress).toBeCloseTo(25 / 45, 5);

    stepGame(state, STAGE_3_DURATION_MS - 25_000 - 1);
    expect(state.status).toBe('playing');

    stepGame(state, 1);
    expect(state.status).toBe('lost');
    expect(state.result?.outcome).toBe('lose');
    expect(state.result?.titleId).toBe('samosa');
    expect(TITLES[state.result!.titleId]).toBe('Bro Came Late');
  });

  describe('stage pass and fail limits', () => {
    it('stage 1 allows 2 expired tickets and still wins if 3 trays are served', () => {
      const state = createInitialState({
        rng: fixedRng(0.1),
        presetOrders: {
          1: [['chai'], ['momos'], ['biscuit'], ['biscuit'], ['biscuit']],
        },
      });

      // Let 2 tickets expire (lifetimes 22s and 26s; ticket 3 is 30s)
      stepGame(state, 26_000);
      expect(state.status).toBe('playing');
      expect(state.expiredTickets).toBe(2);
      expect(state.score).toBe(STARTING_SCORE - 2 * EXPIRED_TICKET_PENALTY);

      // Serve the 3 active tickets before time runs out
      fulfillTicket(state, 0);
      fulfillTicket(state, 1);
      fulfillTicket(state, 2);

      expect(state.stage).toBe(2);
      expect(state.status).toBe('playing');
    });

    it('stage 1 fails immediately on the 3rd expired ticket', () => {
      const state = createInitialState({ rng: fixedRng(0.1) });
      stepGame(state, 29_999);
      expect(state.status).toBe('playing');
      expect(state.expiredTickets).toBe(2);

      stepGame(state, 1);
      expect(state.status).toBe('lost');
      expect(state.expiredTickets).toBe(3);
      expect(state.result?.titleId).toBe('rush');
    });

    it('stage 1 fails at 45 s if only 2/3 trays were served', () => {
      const state = createInitialState({
        rng: fixedRng(0.5),
        presetOrders: {
          1: [['biscuit'], ['biscuit'], ['chai']],
        },
      });
      fulfillTicket(state, 0);
      fulfillTicket(state, 1);
      expect(state.stageServed).toBe(2);
      expect(state.status).toBe('playing');

      // Advance remaining stage time; prevent 3rd ticket expiring by checking at exact remaining stage time
      const left = state.stageTimeLeftMs;
      // Note: remaining ticket expires at 30s so 1 expired total, stage ends at 45s.
      // Serve a fresh replacement? No, just verify stage ends lost with title 'rush'.
      stepGame(state, left);
      expect(state.status).toBe('lost');
      expect(state.stageTimeLeftMs).toBe(0);
      expect(state.result?.titleId).toBe('rush');
    });

    it('stage 2 has shorter patience timers than stage 1', () => {
      for (let i = 0; i < 3; i += 1) {
        expect(STAGE_CONFIGS[2].ticketLifetimesMs[i]).toBeLessThan(
          STAGE_CONFIGS[1].ticketLifetimesMs[i]!,
        );
      }
      expect(STAGE_CONFIGS[2].refillTicketLifetimeMs).toBeLessThan(
        STAGE_CONFIGS[1].refillTicketLifetimeMs,
      );
    });

    it('stage 2 requires 4 two-item trays and accepts items in any order', () => {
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

      fulfillTicket(state, 1);
      fulfillTicket(state, 2);
      expect(state.stage).toBe(2);
      expect(state.stageServed).toBe(3);

      // 4th tray advances to Stage 3
      fulfillTicket(state, 0);
      expect(state.stage).toBe(3);
      expect(state.status).toBe('playing');
    });

    it('stage 2 wrong/partial order empties tray, costs 75, and keeps timer running', () => {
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

    it('stage 3 counts exact green-zone edge as a hit and miss as -50', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });

      // Outside zone -> miss (-50)
      state.boss.markerPos = Math.max(0, state.boss.zoneStart - 0.05);
      serveOrGrab(state);
      expect(state.missedGrabs).toBe(1);
      expect(state.boss.playerGrabs).toBe(0);
      expect(state.score).toBe(STARTING_SCORE - MISSED_GRAB_PENALTY);

      // Exact start edge -> hit
      state.boss.markerPos = state.boss.zoneStart;
      serveOrGrab(state);
      expect(state.boss.playerGrabs).toBe(1);

      // Exact end edge -> hit
      state.boss.markerPos = state.boss.zoneEnd;
      serveOrGrab(state);
      expect(state.boss.playerGrabs).toBe(2);

      // Grabs 3 and 4 escalate speed and shrink the green zone
      const round2Speed = state.boss.speed;
      const round2Width = state.boss.zoneEnd - state.boss.zoneStart;
      state.boss.markerPos = (state.boss.zoneStart + state.boss.zoneEnd) / 2;
      serveOrGrab(state);
      expect(state.boss.playerGrabs).toBe(3);

      const round4Speed = state.boss.speed;
      const round4Width = state.boss.zoneEnd - state.boss.zoneStart;
      expect(round4Speed).toBeGreaterThan(round2Speed);
      expect(round4Width).toBeLessThan(round2Width);

      state.boss.markerPos = state.boss.zoneStart;
      serveOrGrab(state);
      expect(state.boss.playerGrabs).toBe(4);

      const round5Speed = state.boss.speed;
      const round5Width = state.boss.zoneEnd - state.boss.zoneStart;
      expect(round5Speed).toBeGreaterThan(round4Speed);
      expect(round5Width).toBeLessThan(round4Width);

      // Fifth hit wins demo stage 3
      state.boss.markerPos = (state.boss.zoneStart + state.boss.zoneEnd) / 2;
      serveOrGrab(state);
      expect(state.status).toBe('won');
      expect(state.result?.titleId).toBe('win');
      expect(state.result?.score).toBe(STARTING_SCORE - MISSED_GRAB_PENALTY);
    });

    it('stage 3 fails at 45 s with 4/5 grabs', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let i = 0; i < BOSS_GRABS_REQUIRED - 1; i += 1) {
        hitBossGrab(state);
      }
      expect(state.boss.playerGrabs).toBe(BOSS_GRABS_REQUIRED - 1);

      stepGame(state, state.stageTimeLeftMs);
      expect(state.status).toBe('lost');
      expect(state.result?.titleId).toBe('samosa');
    });
  });

  describe('simultaneous win and timeout', () => {
    it('counts serving the final tray at time === 0 as a win in stage 1', () => {
      const state = createInitialState({
        maxStage: 1,
        presetOrders: {
          1: [['biscuit'], ['biscuit'], ['biscuit']],
        },
      });
      fulfillTicket(state, 0);
      fulfillTicket(state, 1);

      // Move stage timer to exact 0 ms while ticket 2 still has time conceptually
      state.stageTimeLeftMs = 0;
      selectTicket(state, 2);
      useStation(state, 'biscuit');
      serveOrGrab(state);
      // Even if stepGame is called with 0 or >0 after, result stays win.
      stepGame(state, 16);

      expect(state.status).toBe('won');
      expect(state.result?.outcome).toBe('win');
    });

    it('counts winning the final samosa grab at the exact end of stage 3 as a win', () => {
      const state = createInitialState({ startStage: 3, isDemo: true, rng: fixedRng(0.5) });
      for (let i = 0; i < BOSS_GRABS_REQUIRED - 1; i += 1) {
        hitBossGrab(state);
      }

      state.stageTimeLeftMs = 0;
      state.boss.crowdProgress = 1;
      state.boss.markerPos = state.boss.zoneStart;
      serveOrGrab(state);
      stepGame(state, 16);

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
      const state = createInitialState({
        presetOrders: {
          1: [['chai'], ['momos'], ['chai']],
        },
      });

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
      stepGame(state, STAGE_CONFIGS[1].ticketLifetimesMs[0]);

      expect(state.expiredTickets).toBe(1);
      expect(state.stations.chai.status).toBe('ready');
      // Replacement ticket has an empty tray; ready chai stayed on station
      expect(state.tickets[0]?.tray).toEqual([]);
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
        state.boss.markerPos = Math.max(0, state.boss.zoneStart - 0.1);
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
          fulfillTicket(state, 0);
          fulfillTicket(state, 1);
          fulfillTicket(state, 2);
          expect(state.status).toBe('won');
        } else {
          stepGame(state, 45_000);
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
    expect(state.stageDurationMs).toBe(45_000);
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
    const state = createInitialState({
      startStage: 2,
      presetOrders: {
        2: [
          ['maggi', 'cold_coffee'],
          ['biscuit', 'patties'],
          ['bread_pakora', 'momos'],
          ['chai', 'patties'],
        ],
      },
    });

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
    const state = createInitialState({
      presetOrders: {
        1: [['maggi'], ['cold_coffee'], ['bread_pakora']],
      },
    });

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

  it('can fulfill a full stage 2 run featuring the new menu items', () => {
    const state = createInitialState({
      startStage: 2,
      rng: fixedRng(0.5),
      presetOrders: {
        2: [
          ['maggi', 'cold_coffee'],
          ['patties', 'bread_pakora'],
          ['cold_coffee', 'biscuit'],
          ['maggi', 'patties'],
        ],
      },
    });

    fulfillTicket(state, 0);
    fulfillTicket(state, 1);
    fulfillTicket(state, 2);
    fulfillTicket(state, 0);

    expect(state.stage).toBe(3);
    expect(state.stageServed).toBe(0);
    expect(state.wrongTrays).toBe(0);
  });

  it('generates valid Stage 1 single-item tickets from the 7-item menu', () => {
    const state = createInitialState({ maxStage: 1, rng: fixedRng(0.5) });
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
