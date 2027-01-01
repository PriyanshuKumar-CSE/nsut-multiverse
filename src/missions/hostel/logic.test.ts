import { describe, expect, it } from 'vitest';
import {
  calculateScore,
  createInitialState,
  getStage2PatrolStatus,
  getStage3DoorStatus,
  NOISE_MAX,
  PLUG_POINT,
  STAGE1_CREAKY_TILES,
  STAGE2_BOIL_RATE_PER_SEC,
  STAGE2_PATROL_WINDOWS,
  STAGE3_MIN_WARDEN_WARNING_SECONDS,
  STAGE3_WARDEN_CHECKS,
  STAGE_DURATIONS,
  stepGame,
  type HostelGameState,
} from './logic';

function moveToward(
  state: HostelGameState,
  targetX: number,
  targetY: number,
  maxSteps = 400,
  dt = 0.05,
): HostelGameState {
  let s = state;
  for (let i = 0; i < maxSteps && s.status === 'playing' && s.stage === 1; i++) {
    const dx = targetX - s.playerX;
    const dy = targetY - s.playerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 14) break;
    s = stepGame(s, { moveX: dx / dist, moveY: dy / dist }, dt);
  }
  return s;
}

describe('Maggi at 2 AM — pure hostel mission logic', () => {
  it('1. a perfect run across all 3 stages wins with valid score and 100-150s duration', () => {
    let state = createInitialState();
    const dt = 0.05;

    // Stage 1: Navigate cleanly around obstacles and creaky tiles to grab all 3 items + plug
    const waypoints: Array<[number, number]> = [
      // Start (112, 138) -> down left lane -> grab Water (142, 438)
      [112, 300],
      [142, 438],
      // Route along wide bottom lane (y=466) -> grab Maggi (818, 446)
      [200, 466],
      [540, 466],
      [818, 446],
      // Route up wide clean lane (x=730) between Creak 3 and Creak 5 -> grab Kettle (828, 144)
      [730, 360],
      [730, 240],
      [776, 188],
      [828, 144],
      // Route back down clean lane -> plug point (480, 268)
      [765, 224],
      [720, 310],
      [548, 310],
      [480, 268],
    ];

    for (const [wx, wy] of waypoints) {
      if (state.stage !== 1 || state.status !== 'playing') break;
      state = moveToward(state, wx, wy, 300, dt);
    }

    expect(state.status).toBe('playing');
    expect(state.stage).toBe(2);
    expect(state.totalElapsed).toBeGreaterThan(15);
    expect(state.totalElapsed).toBeLessThanOrEqual(STAGE_DURATIONS[1]);

    // Stage 2: Boil only when warden is NOT near
    let safetyCounter = 0;
    while (state.status === 'playing' && state.stage === 2 && safetyCounter < 2000) {
      const patrol = getStage2PatrolStatus(state.stageElapsed + dt);
      const safeToHeat = patrol.phase === 'far';
      state = stepGame(state, { holdAction: safeToHeat }, dt);
      safetyCounter++;
    }

    expect(state.status).toBe('playing');
    expect(state.stage).toBe(3);

    // Stage 3: Hide whenever warden door is warning/open, feed every mate immediately when closed
    safetyCounter = 0;
    while (state.status === 'playing' && state.stage === 3 && safetyCounter < 2000) {
      const door = getStage3DoorStatus(state.stageElapsed + dt);
      const shouldHide = door.phase === 'open' || (door.phase === 'warning' && door.remaining < 0.35);
      const feedSlot = !shouldHide && state.mates.length > 0 ? state.mates[0]!.slotIndex : null;
      state = stepGame(state, { holdAction: shouldHide, feedSlot }, dt);
      safetyCounter++;
    }

    expect(state.status).toBe('won');
    expect(state.outcome).toBe('win');
    expect(state.titleId).toBe('masterchef');
    expect(state.reason.length).toBeGreaterThan(10);
    expect(state.matesFed).toBeGreaterThan(0);
    expect(state.totalElapsed).toBeGreaterThanOrEqual(100);
    expect(state.totalElapsed).toBeLessThanOrEqual(150);
    expect(state.score).toBe(calculateScore(state.peakNoise));
    expect(state.score).toBeGreaterThan(600);
    expect(state.score).toBeLessThanOrEqual(1000);
  });

  it('2. doing nothing loses cleanly (in Stage 1, Stage 2 demo, and Stage 3)', () => {
    // Stage 1 idle -> timeout loss
    let s1 = createInitialState();
    for (let i = 0; i < 800 && s1.status === 'playing'; i++) {
      s1 = stepGame(s1, {}, 0.05);
    }
    expect(s1.status).toBe('lost');
    expect(s1.outcome).toBe('lose');
    expect(s1.titleId).toBe('hungry');
    expect(s1.score).toBeGreaterThanOrEqual(0);
    expect(s1.score).toBeLessThanOrEqual(1000);

    // Stage 2 (demo) idle -> timeout loss
    let s2 = createInitialState({ isDemo: true });
    for (let i = 0; i < 1000 && s2.status === 'playing'; i++) {
      s2 = stepGame(s2, {}, 0.05);
    }
    expect(s2.status).toBe('lost');
    expect(s2.outcome).toBe('lose');
    expect(s2.titleId).toBe('hungry');

    // Stage 3 idle -> warden opens door and catches exposed kettle
    let s3 = createInitialState();
    s3.stage = 3;
    s3.stageTimeRemaining = STAGE_DURATIONS[3];
    for (let i = 0; i < 400 && s3.status === 'playing'; i++) {
      s3 = stepGame(s3, {}, 0.05);
    }
    expect(s3.status).toBe('lost');
    expect(s3.outcome).toBe('lose');
    expect(s3.titleId).toBe('confiscated');
  });

  describe('3. exact pass/fail limits for each stage', () => {
    it('Stage 1: fails on creaky-tile noise = 100 and on 35s timeout; requires all 3 items before plug clears', () => {
      // Stepping on creaky tile pushes noise to 100 -> confiscated
      let noisy = createInitialState();
      const creak = STAGE1_CREAKY_TILES[0]!;
      noisy.playerX = creak.x + 20;
      noisy.playerY = creak.y + 20;
      let dir = 1;
      for (let i = 0; i < 200 && noisy.status === 'playing'; i++) {
        noisy = stepGame(noisy, { moveX: dir, moveY: 0 }, 0.05);
        if (noisy.playerX > creak.x + creak.w - 20) dir = -1;
        if (noisy.playerX < creak.x + 20) dir = 1;
      }
      expect(noisy.status).toBe('lost');
      expect(noisy.titleId).toBe('confiscated');
      expect(noisy.noise).toBe(NOISE_MAX);

      // Standing at plug with only 2/3 items does NOT clear Stage 1
      let partial = createInitialState();
      partial.items[0]!.collected = true;
      partial.items[1]!.collected = true;
      partial.playerX = PLUG_POINT.x;
      partial.playerY = PLUG_POINT.y;
      partial = stepGame(partial, {}, 0.1);
      expect(partial.stage).toBe(1);
      expect(partial.plugReady).toBe(false);

      // Collecting 3rd item at plug clears Stage 1
      partial.items[2]!.collected = true;
      partial = stepGame(partial, {}, 0.1);
      expect(partial.stage).toBe(2);
    });

    it('Stage 2: fails if heating during warden near window; demo wins at 100% boil', () => {
      let caught = createInitialState({ isDemo: true });
      const firstNear = STAGE2_PATROL_WINDOWS[0]!.nearStart;
      // Fast-forward quietly to right when warden is at door
      caught = stepGame(caught, { holdAction: false }, firstNear);
      expect(caught.status).toBe('playing');
      // Heat during near window until whistle triggers loss
      for (let i = 0; i < 20 && caught.status === 'playing'; i++) {
        caught = stepGame(caught, { holdAction: true }, 0.05);
      }
      expect(caught.status).toBe('lost');
      expect(caught.titleId).toBe('confiscated');

      // Demo mode finishes immediately with WIN when boil hits 100
      let demoWin = createInitialState({ isDemo: true });
      demoWin.boilProgress = 99.5;
      demoWin = stepGame(demoWin, { holdAction: true }, 0.2);
      expect(demoWin.status).toBe('won');
      expect(demoWin.outcome).toBe('win');
      expect(demoWin.titleId).toBe('masterchef');
    });

    it('Stage 3: warden always gives >= 1s warning; failing to hide loses; mate shouts raise noise to 100', () => {
      // Every warden check guarantees >= 1.0s warning before door opens
      for (const check of STAGE3_WARDEN_CHECKS) {
        expect(check.openStart - check.warningStart).toBeGreaterThanOrEqual(
          STAGE3_MIN_WARDEN_WARNING_SECONDS,
        );
      }

      // Hiding while door is open survives cleanly
      let safe = createInitialState();
      safe.stage = 3;
      safe.stageTimeRemaining = STAGE_DURATIONS[3];
      const check0 = STAGE3_WARDEN_CHECKS[0]!;
      safe.stageElapsed = check0.openStart;
      safe.stageTimeRemaining = STAGE_DURATIONS[3] - check0.openStart;
      for (let i = 0; i < 60; i++) {
        safe = stepGame(safe, { holdAction: true }, 0.05);
      }
      expect(safe.status).toBe('playing');

      // Ignoring 3 hostel mates causes shouts -> noise hits 100 -> loss
      let loud = createInitialState();
      loud.stage = 3;
      loud.stageTimeRemaining = STAGE_DURATIONS[3];
      loud.noise = 70;
      loud.mates = [
        { id: 1, slotIndex: 0, patience: 0.05, maxPatience: 5, line: 'Bro?' },
      ];
      loud = stepGame(loud, { holdAction: false }, 0.1);
      expect(loud.status).toBe('lost');
      expect(loud.titleId).toBe('confiscated');
    });
  });

  it('4. winning and timing out at the exact same moment counts as a WIN', () => {
    // Stage 1 clear on exact timeout tick -> advances to Stage 2 (not loss)
    let s1 = createInitialState();
    s1.items.forEach((item) => {
      item.collected = true;
    });
    s1.plugReady = true;
    s1.playerX = PLUG_POINT.x;
    s1.playerY = PLUG_POINT.y;
    s1.stageTimeRemaining = 0.05;
    s1 = stepGame(s1, {}, 0.05);
    expect(s1.status).toBe('playing');
    expect(s1.stage).toBe(2);

    // Stage 2 (demo) reaches 100% boil on exact timeout tick -> WIN
    let s2 = createInitialState({ isDemo: true });
    s2.stageTimeRemaining = 0.1;
    s2.boilProgress = 100 - STAGE2_BOIL_RATE_PER_SEC * 0.1;
    s2 = stepGame(s2, { holdAction: true }, 0.1);
    expect(s2.stageTimeRemaining).toBe(0);
    expect(s2.status).toBe('won');
    expect(s2.outcome).toBe('win');

    // Stage 3 hits 0 remaining cleanly -> WIN
    let s3 = createInitialState();
    s3.stage = 3;
    s3.stageElapsed = STAGE_DURATIONS[3] - 0.1;
    s3.stageTimeRemaining = 0.1;
    s3 = stepGame(s3, { holdAction: false }, 0.1);
    expect(s3.stageTimeRemaining).toBe(0);
    expect(s3.status).toBe('won');
    expect(s3.outcome).toBe('win');
  });

  it('5. score always stays strictly within 0-1000 across all peak noise values and outcomes', () => {
    const samples = [-500, -1, 0, 12.4, 50, 99.9, 100, 150, 200, 999, Number.NaN, Number.POSITIVE_INFINITY];
    for (const peak of samples) {
      const score = calculateScore(peak);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1000);
      expect(Number.isNaN(score)).toBe(false);
    }

    expect(calculateScore(0)).toBe(1000);
    expect(calculateScore(20)).toBe(900);
    expect(calculateScore(100)).toBe(500);
    expect(calculateScore(200)).toBe(0);
    expect(calculateScore(250)).toBe(0);

    // High-noise win stays clamped in 0-1000
    let riskyWin = createInitialState({ isDemo: true });
    riskyWin.peakNoise = 99;
    riskyWin.boilProgress = 99.8;
    riskyWin = stepGame(riskyWin, { holdAction: true }, 0.1);
    expect(riskyWin.status).toBe('won');
    expect(riskyWin.score).toBeGreaterThanOrEqual(0);
    expect(riskyWin.score).toBeLessThanOrEqual(1000);
  });
});
