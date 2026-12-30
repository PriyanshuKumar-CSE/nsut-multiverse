import { describe, expect, it } from 'vitest';
import { BALLS, RUN_UP, TARGETS, WINDOWS, newCricket, skipCard, swing, tickCricket, timing, type Cricket, type Kind, type Side } from './cricket';
import { KICK_AT, SHOTS, dive, flightOf, newFootball, tickFootball, type Football } from './football';
import { newMatchDay, play, score, skipCard as skip, tick, titleFor, type MatchDay } from './logic';
import { COINS_NEEDED, LAP, LAP_TIME, isOnGrass, newTrack, tickTrack, type Steering, type Track } from './track';

/** Different numbers for each seed, but always the same ones. */
function dice(seed: number): () => number {
  let last = seed;
  return () => (last = (last * 16807) % 2147483647) / 2147483647;
}
const SEEDS = Array.from({ length: 40 }, (_, index) => index * 7919 + 11);
const FRAME = 1 / 60;
const RUNNING: Steering = { side: 0, isSprinting: false };

/** A ball at the bat, `offset` seconds after the perfect moment. */
const atBat = (props: Partial<Cricket> = {}, offset = 0): Cricket => {
  const ball = { kind: 'FAST', line: 1, kmh: 130, flight: 0.5, bounce: 0.75, height: 0.83, ...props.ball } as const;
  return { ...newCricket(dice(1)), phase: 'live', blocked: 0, ...props, ball, age: RUN_UP + ball.flight + offset };
};
const runsFor = (offset: number, aim: Side, isPower = false, line: Side = 1) =>
  swing(atBat({ ball: { line } as Cricket['ball'] }, offset), aim, isPower).shot!.runs;

/** Steers to the closest coin ahead, and around the stalls. */
function steerWell({ lap, lane, allCoins, stalls }: Track): Steering {
  const stall = stalls.find((one) => one.lap > lap && (one.lap - lap) * lane < 6 && Math.abs(one.lane - lane) < 1.3);
  const coin = allCoins.find((one) => !one.isTaken && (one.lap - lap) * lane > 1);
  const to = stall ? lane + (stall.lane > lane && lane > 37 ? -2 : 2) : (coin?.lane ?? lane);
  return { side: Math.abs(to - lane) < 0.25 ? 0 : Math.sign(to - lane), isSprinting: false };
}

function playWell(day: MatchDay): { day: MatchDay; seconds: number } {
  let seconds = 0;
  for (; day.status === 'playing' && seconds < 400; seconds += FRAME) {
    const { now } = day;
    if (now.sport === 'cricket' && now.phase === 'live' && timing(now) >= -FRAME / 2) day = play(day, now.ball.line);
    if (now.sport === 'football' && now.phase === 'live' && now.age > KICK_AT + 0.3) day = play(day, now.aim);
    day = tick(day, FRAME, now.sport === 'track' ? steerWell(now) : undefined);
  }
  return { day, seconds };
}

function doNothing(day: MatchDay): MatchDay {
  for (let frame = 0; day.status === 'playing' && frame < 60 * 400; frame++) day = tick(day, FRAME);
  return day;
}

describe('a whole Match Day', () => {
  it('can be won, whatever the bowler and the striker do', () => {
    for (const seed of SEEDS) {
      const { day, seconds } = playWell(newMatchDay(1, false, dice(seed)));
      expect(day.status).toBe('won');
      expect(day.stage).toBe(3);
      expect(titleFor(day)).toBe('won');
      expect(score(day)).toBeGreaterThan(700);
      expect(score(day)).toBeLessThanOrEqual(1000);
      expect(seconds).toBeGreaterThan(80);
      expect(seconds).toBeLessThan(150);
    }
  });

  it('is lost by doing nothing, in every stage', () => {
    for (const stage of [1, 2, 3] as const) {
      const day = doNothing(newMatchDay(stage, false, dice(5)));
      expect(day.status).toBe('lost');
      expect(day.stage).toBe(stage);
      expect(score(day)).toBe((stage - 1) * 150);
      expect(day.reason).not.toBe('');
    }
  });

  it('stops after cricket in the demo', () => {
    const { day, seconds } = playWell(newMatchDay(1, true, dice(3)));
    expect([day.status, day.stage]).toEqual(['won', 1]);
    expect(score(day)).toBeGreaterThanOrEqual(600);
    expect(seconds).toBeGreaterThan(20);
    expect(seconds).toBeLessThan(40);
    expect(score(doNothing(newMatchDay(1, true, dice(3))))).toBe(0);
  });

  it('never changes after it ends', () => {
    const { day } = playWell(newMatchDay(1, true, dice(3)));
    expect(play(tick(day, 9), 1)).toBe(day);
  });

  it('keeps the score between 0 and 1000', () => {
    const best: MatchDay = { ...newMatchDay(3, false, dice(1)), status: 'won', extraRuns: 99, extraSaves: 9, trackPoints: 9999 };
    expect(score(best)).toBe(1000);
    expect(score({ ...best, extraRuns: 0, extraSaves: 0, trackPoints: 0 })).toBe(600);
    expect(score({ ...best, extraRuns: 3, extraSaves: 1, trackPoints: 500 })).toBe(600 + 30 + 50 + 100);
    expect(score({ ...best, status: 'lost' })).toBe(300);
  });

  it('says why the sport that was just played was lost', () => {
    const reasonIn = (stage: 1 | 2 | 3, blockedShots: number) => {
      const day = newMatchDay(stage, false, dice(5));
      return doNothing({ ...day, blockedShots, now: day.now.sport === 'cricket' ? { ...day.now, blockedShots } : day.now }).reason;
    };
    expect(reasonIn(1, 3)).toContain('tail');
    expect(reasonIn(1, 2)).toContain('0 runs');
    expect(reasonIn(2, 3)).toContain('0 saves');
    expect(reasonIn(3, 3)).toContain('coins');
  });

  it('gives the dog its Title from the third blocked shot', () => {
    const lost: MatchDay = { ...newMatchDay(1, false, dice(1)), status: 'lost' };
    expect(titleFor({ ...lost, blockedShots: 2 })).toBe('lost');
    expect(titleFor({ ...lost, blockedShots: 3 })).toBe('dog');
    expect(titleFor({ ...lost, blockedShots: 3, status: 'won' })).toBe('won');
  });
});

describe('hitting the ball', () => {
  const { normal, power } = WINDOWS;
  const [just, over] = [-0.0001, 0.0001];

  it.each([
    [normal.sweetSpot, 6, 4],
    [normal.perfect, 4, 4],
    [normal.good, 4, 1],
    [normal.late, 1, 0],
  ])('to the right side, %f s from perfect, is the exact edge between %i and %i runs', (edge, inside, outside) => {
    for (const early of [-1, 1]) {
      expect(runsFor(early * (edge + just), 1)).toBe(inside);
      expect(runsFor(early * (edge + over), 1)).toBe(outside);
    }
  });

  it.each([
    [power.perfect, 6, 4],
    [power.good, 4, 0],
  ])('with power, %f s from perfect, is the exact edge between %i and %i runs', (edge, inside, outside) => {
    for (const early of [-1, 1]) {
      expect(runsFor(early * (edge + just), 1, true)).toBe(inside);
      expect(runsFor(early * (edge + over), 1, true)).toBe(outside);
    }
  });

  it('straight gives less, unless it is a yorker', () => {
    expect([runsFor(0, 0), runsFor(0, 0, true), runsFor(0.1, 0), runsFor(0.1, 0, true)]).toEqual([2, 4, 1, 1]);
    expect(runsFor(0, 0, false, 0)).toBe(6);
  });

  it('to the wrong side gives nothing', () => {
    expect(runsFor(0, -1)).toBe(0);
    expect(runsFor(0, 1, true, -1)).toBe(0);
  });

  it('counts from when the finger went down', () => {
    const late = atBat({}, 0.12);
    expect(swing(late, 1, false).shot!.runs).toBe(4);
    expect(swing(late, 1, false, late.age - 0.12).shot!.runs).toBe(6);
  });

  it('only works while the ball is coming, and once', () => {
    const cricket = newCricket(dice(1));
    expect(swing(cricket, 1, false)).toBe(cricket);
    const hit = swing(atBat(), 1, false);
    expect(swing(hit, 1, false)).toBe(hit);
    expect(hit.ballsBowled).toBe(1);
  });

  it('to the blocked side gives the ball to the dog', () => {
    const dog = swing(atBat({ chase: 1, blocked: -1 }), -1, false);
    expect(dog.shot).toMatchObject({ runs: 0, isBlocked: true });
    expect(dog.blockedShots).toBe(1);
    for (const isPower of [false, true]) {
      expect(swing(atBat({ chase: 1, blocked: -1 }, normal.late + just), -1, isPower).blockedShots).toBe(1);
      expect(swing(atBat({ chase: 1, blocked: -1 }, normal.late + over), -1, isPower).blockedShots).toBe(0);
    }
  });

  it('is a dot ball for someone who waits', () => {
    const waiting = atBat({}, WINDOWS.normal.late - 0.001);
    expect(tickCricket(waiting, 0.0005, dice(1)).phase).toBe('live');
    expect(tickCricket(waiting, 0.002, dice(1)).shot).toMatchObject({ runs: 0, isLeft: true });
  });
});

describe('a chase', () => {
  const after = (props: Partial<Cricket>) => tickCricket({ ...atBat(), phase: 'after', age: 9, ...props }, FRAME, dice(1));

  it.each([0, 1, 2] as const)('number %i ends exactly at its target', (chase) => {
    const target = TARGETS[chase];
    const short = after({ chase, runs: target - 1, ballsBowled: 5 });
    expect([short.phase, short.chase, short.result]).toEqual(['ready', chase, undefined]);
    expect(after({ chase, runs: target - 1, ballsBowled: BALLS }).result).toBe('lost');

    const done = after({ chase, runs: target + 2, ballsBowled: BALLS });
    expect(done.extraRuns).toBe(2);
    if (chase === 2) expect(done.result).toBe('won');
    else expect([done.chase, done.runs, done.ballsBowled, done.result]).toEqual([chase + 1, 0, 0, undefined]);
  });

  it('has the right six balls, and never blocks the side to hit to', () => {
    const expected: Record<number, Kind[]> = {
      0: ['BOUNCER', 'FAST', 'FAST', 'LEG SPIN', 'OFF SPIN', 'YORKER'],
      1: ['BOUNCER', 'FAST', 'LEG SPIN', 'OFF SPIN', 'SWING', 'YORKER'],
      2: ['BOUNCER', 'FAST', 'LEG SPIN', 'OFF SPIN', 'SWING', 'YORKER'],
    };
    for (const seed of SEEDS) {
      const random = dice(seed);
      let cricket = skipCard(newCricket(random));
      for (const chase of [0, 1, 2]) {
        expect([...cricket.over].sort()).toEqual(expected[chase]);
        for (let bowled = 0; bowled < BALLS; bowled++) {
          const { ball, blocked } = cricket;
          if (chase === 0) expect(blocked).toBe(0);
          else {
            expect(Math.abs(blocked)).toBe(1);
            expect(blocked).not.toBe(ball.line);
          }
          expect(ball.kind).toBe(cricket.over[bowled]);
          expect(ball.flight).toBeGreaterThan(0.4);
          // The last ball reaches the target, so the next chase starts.
          cricket = tickCricket({ ...cricket, phase: 'after', age: 9, ballsBowled: bowled + 1, runs: bowled === 5 ? 99 : 0 }, FRAME, random);
        }
      }
      expect(cricket.result).toBe('won');
    }
  });
});

describe('penalties', () => {
  const shoot = (football: Football, side?: Side): Football => {
    const live: Football = { ...football, phase: 'live', age: KICK_AT };
    return tickFootball(side === undefined ? live : dive(live, side), 1, dice(1));
  };

  it('are saved by diving the right way, once', () => {
    for (const aim of [-1, 0, 1] as const) {
      const football = { ...newFootball(dice(1)), aim };
      for (const side of [-1, 0, 1] as const) expect(shoot(football, side).isSaved).toBe(side === aim);
      expect(shoot(football).isSaved).toBe(false);
    }
    const dived = dive({ ...newFootball(dice(1)), phase: 'live' }, 1);
    expect(dive(dived, -1).dive).toBe(1);
  });

  it('can be saved until the ball is in the goal', () => {
    const flying: Football = { ...newFootball(dice(1)), aim: 1, phase: 'live', age: KICK_AT + 0.65 - 0.001 };
    expect(tickFootball(flying, 0.0005, dice(1)).phase).toBe('live');
    expect(tickFootball(dive(flying, 1), 0.002, dice(1)).isSaved).toBe(true);
    const scored = tickFootball(flying, 0.002, dice(1));
    expect(scored).toMatchObject({ phase: 'after', isSaved: false });
    expect(dive(scored, 1)).toBe(scored);
  });

  it('are each faster than the last', () => {
    const flights = [0, 1, 2, 3, 4].map((shotsTaken) => flightOf({ shotsTaken }));
    expect(flights).toEqual([...flights].sort((a, b) => b - a));
    expect(new Set(flights).size).toBe(SHOTS);
    expect(flights[4]).toBeCloseTo(0.51);
  });

  it('need 3 saves out of 5', () => {
    const last = (saves: number) => tickFootball({ ...newFootball(dice(1)), phase: 'after', age: 9, shotsTaken: 4, saves }, FRAME, dice(1));
    expect(last(2).result).toBe('lost');
    expect(last(3).result).toBe('won');
    expect(tickFootball({ ...newFootball(dice(1)), phase: 'after', age: 9, shotsTaken: 3, saves: 3 }, FRAME, dice(1)).result).toBeUndefined();
  });
});

describe('the lap', () => {
  const racing = (props: Partial<Track> = {}): Track => ({ ...newTrack(), phase: 'live', allCoins: [], stalls: [], ...props });
  const nearEnd = { lap: LAP - 0.0001, speed: 10.8 };

  it('needs 15 coins', () => {
    expect(tickTrack(racing({ ...nearEnd, coins: COINS_NEEDED - 1 }), FRAME, RUNNING)).toMatchObject({ phase: 'after', hasWon: false });
    const won = tickTrack(racing({ ...nearEnd, coins: COINS_NEEDED }), FRAME, RUNNING);
    expect(won).toMatchObject({ phase: 'after', hasWon: true });
    expect(tickTrack(won, 5, RUNNING).result).toBe('won');
  });

  it('counts crossing the line as the time runs out', () => {
    expect(tickTrack(racing({ ...nearEnd, coins: 20, timeLeft: 0.001 }), FRAME, RUNNING).hasWon).toBe(true);
    expect(tickTrack(racing({ lap: 3, coins: 20, timeLeft: 0.001 }), FRAME, RUNNING)).toMatchObject({ phase: 'after', hasWon: false, timeLeft: 0 });
  });

  it('stops after exactly 42 seconds', () => {
    const slow = racing({ lane: 20 });
    expect(tickTrack(slow, LAP_TIME - 0.05, RUNNING).phase).toBe('live');
    expect(tickTrack(slow, LAP_TIME + 0.05, RUNNING)).toMatchObject({ phase: 'after', message: 'Time up!' });
  });

  it('is slow on the grass, and fast in a sprint', () => {
    const speedAfter = (props: Partial<Track>, steering = RUNNING) => tickTrack(racing(props), 1.5, steering).speed;
    expect(speedAfter({ lane: 30 })).toBeCloseTo(3.3, 1);
    expect(speedAfter({})).toBeCloseTo(10.8, 1);
    expect(speedAfter({}, { side: 0, isSprinting: true })).toBeCloseTo(15.6, 1);
    expect([34.99, 35, 43.96, 43.97].map((lane) => isOnGrass(racing({ lane })))).toEqual([true, false, false, true]);
  });

  it('uses energy to sprint, until there is none', () => {
    const tired = tickTrack(racing(), 3.4, { side: 0, isSprinting: true });
    expect(tired.energy).toBeLessThan(3);
    const sprint = (energy: number) => tickTrack(racing({ energy }), FRAME, { side: 0, isSprinting: true }).isSprinting;
    expect([sprint(1), sprint(1.01)]).toEqual([false, true]);
    expect(tickTrack(racing({ energy: 50 }), 1, RUNNING).energy).toBeCloseTo(59);
  });

  it('loses 1.5 seconds and the streak at a stall, once', () => {
    const stall = { lap: 0.005, lane: 39.5, home: 39.5, speed: 0, isPassed: false };
    const bumped = tickTrack(racing({ stalls: [stall], streak: 4, speed: 10.8, age: 0 }), FRAME, RUNNING);
    expect(bumped.timeLeft).toBeCloseTo(LAP_TIME - 1.5 - FRAME);
    expect(bumped.streak).toBe(0);
    expect(tickTrack(bumped, FRAME, RUNNING).timeLeft).toBeCloseTo(LAP_TIME - 1.5 - 2 * FRAME);
  });

  it('reaches coins and stalls at exact distances', () => {
    const still = racing({ lap: 1, lane: 40 });
    const frozen = (props: Partial<Track>) => tickTrack({ ...still, ...props }, 1e-6, RUNNING);
    const near = 0.001;
    for (const [along, across, isTouched] of [[1.02 - near, 0, true], [1.02 + near, 0, false], [0, 1.14 - near, true], [0, 1.14 + near, false]] as const) {
      expect(frozen({ allCoins: [{ lap: 1 + along / 40, lane: 40 + across, isTaken: false }] }).coins).toBe(isTouched ? 1 : 0);
    }
    for (const [along, across, isTouched] of [[0.7 - near, 0, true], [0.7 + near, 0, false], [0, 0.82 - near, true], [0, 0.82 + near, false]] as const) {
      const home = 40 + across;
      // It starts in the middle of its walk when sin(age * 2 + home) is 0.
      const age = (Math.PI * 14 - home) / 2;
      expect(frozen({ age, stalls: [{ lap: 1 + along / 40, lane: home, home, speed: 0, isPassed: false }] }).slowFor > 0).toBe(isTouched);
    }
  });

  it('is slow for 0.72 seconds after a stall', () => {
    const bumped = racing({ slowFor: 0.72, speed: 1.8 });
    expect(tickTrack(bumped, 0.7, RUNNING).speed).toBeCloseTo(2, 1);
    expect(tickTrack(bumped, 1.2, RUNNING).speed).toBeGreaterThan(9);
  });

  it('gives 10 points for a coin, and 50 for every fifth in a row', () => {
    const coin = { lap: 0.005, lane: 39.5, isTaken: false };
    for (const [streak, points] of [[0, 10], [3, 10], [4, 50], [9, 50]] as const) {
      const after = tickTrack(racing({ allCoins: [coin], streak }), FRAME, RUNNING);
      expect([after.coins, after.points, after.streak]).toEqual([1, points, streak + 1]);
      expect(tickTrack(after, FRAME, RUNNING).coins).toBe(1);
    }
  });

  it('can skip the card', () => {
    expect(skip(newMatchDay(3, false, dice(1))).now.phase).toBe('live');
  });
});
