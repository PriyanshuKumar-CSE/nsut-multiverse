import { describe, expect, it } from 'vitest';
import { CHATTERS, CIRCLE, chatterAt } from './chatters';
import { act, answer, chattersNow, goalOf, isSilent, moodNow, nearby, newDay, score, speak, tick, titleFor, wayToGoal, type Day } from './logic';
import { AFTER_STAIRS, CHAI, CLERK, DEMO_START, ENTRANCE, ROUND_PLACES, distance, fits, pathTo, type Place, type Point } from './map';
import {
  HR_QUESTIONS,
  MOODS,
  NO_ANSWER,
  POINTS,
  RESUME_QUESTIONS,
  SPEAKERS,
  TOPICS,
  type Mood,
} from './questions';

/** Always gives the same "random" numbers, so every test run is the same. */
function fixedRandom(seed = 1): () => number {
  let value = seed;
  return () => {
    value = (value * 16_807) % 2_147_483_647;
    return value / 2_147_483_647;
  };
}

const start = (stage: 1 | 2 | 3 = 1, oneStageOnly = false, seed = 1) =>
  newDay(stage, oneStageOnly, fixedRandom(seed));

/** Lets time pass in small steps, like the game does, until something is true. */
function waitUntil(day: Day, isReady: (now: Day) => boolean): Day {
  for (let steps = 0; steps < 20_000; steps++) {
    if (isReady(day) || day.status !== 'playing') return day;
    day = tick(day, 10);
  }
  throw new Error('That never happened');
}
/** Puts the player at the seat as their name is called, and sits down. */
const sitDown = (day: Day): Day =>
  day.phase === 'walking' ? act({ ...day, hasCard: true, busy: undefined, player: ROUND_PLACES[day.stage].stand, clockMs: Math.max(day.clockMs, day.callMs) }) : day;
const untilAsked = (day: Day) => waitUntil(sitDown(day), ({ phase }) => phase === 'asking');

function answerResume(day: Day, isGood: boolean): Day {
  const asked = tick(untilAsked(day), 1000);
  const answers = asked.plan.resume[asked.questionIndex]!.answers;
  return answer(asked, answers.findIndex((option) => option.isGood === isGood));
}

describe('the resume round', () => {
  it('keeps Confidence after a good answer, and shows its reaction', () => {
    const after = answerResume(start(), true);
    expect(after.confidence).toBe(3);
    expect(after.phase).toBe('reacting');
    expect(after.reply?.isGood).toBe(true);
    expect(after.reply?.line).not.toBe('');
  });

  it('costs 1 Confidence for a bad answer', () => {
    expect(answerResume(start(), false).confidence).toBe(2);
  });

  it('costs 1 Confidence to say nothing for 7 seconds, and not a moment less', () => {
    const asked = untilAsked(start());
    const lastMoment = tick(asked, 7000 - asked.phaseMs);
    expect(lastMoment.phase).toBe('asking');
    expect(tick(lastMoment, 1).confidence).toBe(2);
  });

  it('still counts a good answer at the very last moment', () => {
    const asked = untilAsked(start());
    const lastMoment = tick(asked, 7000 - asked.phaseMs);
    const good = lastMoment.plan.resume[0]!.answers.findIndex(({ isGood }) => isGood);
    expect(answer(lastMoment, good).confidence).toBe(3);
  });

  it('is passed after 2 questions, and Confidence carries on', () => {
    let day = start();
    for (const isGood of [false, false]) day = answerResume(day, isGood);
    day = waitUntil(day, ({ stage }) => stage === 2);
    expect(day.stage).toBe(2);
    expect(day.confidence).toBe(1);
  });

  it('is lost when Confidence runs out', () => {
    let day: Day = { ...start(), confidence: 2 };
    for (const isGood of [false, false]) day = answerResume(day, isGood);
    day = waitUntil(day, () => false);
    expect(day.status).toBe('lost');
    expect(day.stage).toBe(1);
  });

  it('ignores a second answer, and an answer mashed before the question can be read', () => {
    const answered = answerResume(start(), true);
    expect(answer(answered, 0)).toBe(answered);
    const justAsked = untilAsked(start());
    expect(answer(justAsked, 0)).toBe(justAsked);
  });
});

const untilTalking = (day: Day) => waitUntil(sitDown(day), ({ phase, phaseMs }) => phase === 'talking' && phaseMs > 1000);
const untilSilent = (day: Day) => waitUntil(untilTalking(day), isSilent);
/** Waits out the current silence too, so that the next one is a new one. */
const pastSilence = (day: Day) => tick(waitUntil(day, (now) => !isSilent(now)), 300);

describe('the group discussion', () => {
  it('gives a point for speaking in a silence', () => {
    const after = speak(untilSilent(start(2)));
    expect(after.points).toBe(1);
    expect(after.confidence).toBe(3);
  });

  it('costs 1 Confidence to interrupt', () => {
    const after = speak(untilTalking(start(2)));
    expect(after.points).toBe(0);
    expect(after.confidence).toBe(2);
  });

  it('gives only one point in each silence', () => {
    const once = speak(untilSilent(start(2)));
    const twice = speak(tick(once, 100));
    expect(twice.points).toBe(1);
    expect(twice.confidence).toBe(3);
  });

  it('forgives speaking up to 250 ms after a silence ends', () => {
    const silence = untilSilent(start(2));
    // A silence lasts 1200 ms.
    expect(speak(tick(silence, 1440)).points).toBe(1);
    expect(speak(tick(silence, 1470)).confidence).toBe(2);
  });

  it('ignores a tap left over from the instructions', () => {
    const justStarted = sitDown(start(2));
    expect(speak(justStarted)).toBe(justStarted);
  });

  it('lets the player speak in a silence that starts just after they interrupted', () => {
    const talking = untilTalking(start(2));
    const justBefore = tick(talking, talking.plan.silences[0]! - talking.phaseMs - 100);
    const interrupted = speak(justBefore);
    expect(interrupted.confidence).toBe(2);
    expect(speak(tick(interrupted, 300)).points).toBe(1);
  });

  it('counts the last point at the very last moment', () => {
    const last = { ...untilTalking(start(2)), points: 2 };
    // The last silence, its 1200 ms, and the 250 ms after it.
    const lastMoment = tick(last, last.plan.silences.at(-1)! + 1450 - last.phaseMs);
    expect(waitUntil(speak(lastMoment), ({ stage }) => stage === 3).stage).toBe(3);
  });

  it('does not punish mashing twice for one mistake', () => {
    let day = speak(untilTalking(start(2)));
    for (let press = 0; press < 9; press++) day = speak(tick(day, 100));
    expect(day.confidence).toBe(2);
  });

  it('is passed as soon as 3 points are made', () => {
    let day = start(2);
    for (let point = 0; point < 3; point++) day = speak(untilSilent(pastSilence(untilTalking(day))));
    expect(day.points).toBe(3);
    expect(day.phase).toBe('reacting');
    expect(waitUntil(day, ({ stage }) => stage === 3).stage).toBe(3);
  });

  it('is lost with only 2 points, even with full Confidence', () => {
    let day = start(2);
    for (let point = 0; point < 2; point++) day = speak(untilSilent(pastSilence(untilTalking(day))));
    day = waitUntil(day, () => false);
    expect(day.status).toBe('lost');
    expect(day.confidence).toBe(3);
  });

  it('is lost after 3 interruptions', () => {
    let day = untilTalking(start(2));
    for (let mistake = 0; mistake < 3; mistake++) {
      day = tick(speak(waitUntil(day, (now) => !isSilent(now))), 1100);
    }
    expect(day.confidence).toBe(0);
    expect(waitUntil(day, () => false).status).toBe('lost');
  });

  it('always has at least 4 silences in its 26.5 seconds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { silences } = start(2, false, seed).plan;
      expect(silences.length).toBeGreaterThanOrEqual(4);
      expect(silences.at(-1)! + 1200).toBeLessThanOrEqual(26_500);
    }
  });
});

/** Waits this long, then gives the answer for a mood. */
function answerHr(day: Day, waitMs: number, choose: (now: Day) => Mood): Day {
  const asked = tick(untilAsked(day), waitMs);
  const { answers } = asked.plan.hr[asked.questionIndex]!;
  return answer(
    asked,
    answers.findIndex(({ pleases }) => pleases === choose(asked)),
  );
}
const reactionTo = (day: Day) => waitUntil(day, ({ phase }) => phase !== 'reacting');

describe('the HR round', () => {
  it('keeps Confidence when the answer suits the mood', () => {
    const after = answerHr(start(3), 1000, moodNow);
    expect(after.reply?.isGood).toBe(true);
    expect(after.confidence).toBe(3);
  });

  it('costs 1 Confidence when it suits another mood', () => {
    const after = answerHr(start(3), 1000, (now) => MOODS.find((mood) => mood !== moodNow(now))!);
    expect(after.reply?.isGood).toBe(false);
    expect(after.confidence).toBe(2);
  });

  it('shows all three moods in the first three questions', () => {
    let day = start(3);
    const seen = new Set<Mood>();
    for (let question = 0; question < 3; question++) {
      seen.add(moodNow(untilAsked(day)));
      day = reactionTo(answerHr(day, 1000, moodNow));
    }
    expect(seen.size).toBe(3);
  });

  it('changes to another mood 3 seconds into the last two questions only', () => {
    let day = start(3);
    const changes: boolean[] = [];
    for (let question = 0; question < 3; question++) {
      const asked = untilAsked(day);
      changes.push(moodNow(tick(asked, 2900)) !== moodNow(tick(asked, 3100)));
      day = reactionTo(answerHr(day, 1000, moodNow));
    }
    expect(changes).toEqual([false, true, true]);
  });

  it('forgives an answer for the old mood until 600 ms after a change', () => {
    let day = start(3);
    day = reactionTo(answerHr(day, 1000, moodNow));
    const oldMood = moodNow(untilAsked(day));
    expect(answerHr(day, 3500, () => oldMood).reply?.isGood).toBe(true);
    expect(answerHr(day, 3700, () => oldMood).reply?.isGood).toBe(false);
  });

  it('is won by the last answer at the very last moment', () => {
    const last = { ...untilAsked(start(3)), questionIndex: 2, confidence: 1 };
    const end = answerHr(last, 8000 - last.phaseMs, moodNow);
    expect(waitUntil(end, () => false).status).toBe('won');
  });

  it('gives 8 seconds to answer', () => {
    const asked = untilAsked(start(3));
    const lastMoment = tick(asked, 8000 - asked.phaseMs);
    expect(lastMoment.confidence).toBe(3);
    expect(tick(lastMoment, 1).confidence).toBe(2);
  });
});

/** Which way to push to walk along the arrows on the floor. */
function towards(day: Day, goal: Place, path: readonly Point[] = pathTo(day.player, goal, 3)): { x: number; y: number } {
  const to = path.at(-1) ?? goal;
  const far = Math.max(1, distance(day.player, to));
  return { x: (to.x - day.player.x) / far, y: (to.y - day.player.y) / far };
}

describe('walking', () => {
  const walkFor = (day: Day, ms: number, push: { x: number; y: number }) => {
    for (let passed = 0; passed < ms; passed += 20) day = tick(day, 20, push);
    return day;
  };
  const alone = (player: Place, more: Partial<Day> = {}): Day => ({ ...start(), met: CHATTERS.map(({ id }) => id), player, ...more });
  const walkTo = (day: Day, goal: Place) => {
    for (let steps = 0; steps < 3000 && distance(day.player, goal) > 20; steps++) day = tick(day, 10, towards(day, goal));
    return day;
  };

  it('starts at the entrance, and in Demo Mode just outside the corner office', () => {
    expect(start().player).toEqual(ENTRANCE);
    expect(start(3, true).player).toEqual(DEMO_START);
  });

  it('is stopped by walls, even after a long wait', () => {
    const day = tick(alone(ENTRANCE), 9000, { x: -1, y: 0 });
    expect(fits(0, day.player)).toBe(true);
    expect(day.player.x).toBeGreaterThan(1060);
  });

  it('changes floors on the stairs', () => {
    const up = walkFor(alone({ floor: 0, ...AFTER_STAIRS }), 400, { x: 0, y: -1 });
    expect(up.player.floor).toBe(1);
    expect(walkFor({ ...up, player: { floor: 1, ...AFTER_STAIRS } }, 400, { x: 0, y: -1 }).player.floor).toBe(0);
  });

  it('gives the ID card at the clerk, who takes 2.2 seconds', () => {
    const asked = act(alone(CLERK));
    expect(goalOf(asked)).toEqual(CLERK);
    expect(tick(asked, 2100).hasCard).toBe(false);
    expect(tick(asked, 2200).hasCard).toBe(true);
    expect(goalOf(tick(asked, 2200))).toEqual(ROUND_PLACES[1].stand);
  });

  it('needs the ID card before the first round, and the call', () => {
    const seat = ROUND_PLACES[1].stand;
    expect(act(alone(seat, { clockMs: 33_000 })).phase).toBe('walking');
    expect(act(alone(seat, { hasCard: true, clockMs: 31_999 })).phase).toBe('walking');
    expect(act(alone(seat, { hasCard: true, clockMs: 32_000 })).phase).toBe('asking');
  });

  it('costs 1 Confidence, once, not to be there when called', () => {
    const late = tick(alone(ENTRANCE), 32_001);
    expect(late.confidence).toBe(2);
    expect(tick(late, 5000).confidence).toBe(2);
    expect(tick(alone(ROUND_PLACES[1].stand, { hasCard: true }), 32_001).confidence).toBe(3);
  });

  it.each([[1, 42_000], [2, 76_000], [3, 116_000]] as const)('is lost after the last call in stage %i at %i ms, but not a moment before', (stage, lastCallMs) => {
    const last = tick({ ...start(stage), met: CHATTERS.map(({ id }) => id), hasCard: true, player: ROUND_PLACES[stage].stand }, lastCallMs);
    expect(act(last).phase).not.toBe('walking');
    expect(tick(last, 1).status).toBe('lost');
  });

  it('has chai that gives back 1 Confidence, once a day before the last round, and never above 3', () => {
    const drink = (day: Day) => tick(act(day), 1800);
    expect(drink(alone(CHAI, { confidence: 1 })).confidence).toBe(2);
    expect(drink(drink(alone(CHAI, { confidence: 1 }))).confidence).toBe(2);
    expect(nearby(alone(CHAI))).toBeUndefined();
    expect(nearby(alone(CHAI, { confidence: 1, stage: 3 }))).toBeUndefined();
    expect(drink(alone(CHAI)).confidence).toBe(3);
  });

  it('gives time for a chai between the first two rounds without being late', () => {
    let day: Day = { ...answerResume(answerResume(start(), false), true), met: CHATTERS.map(({ id }) => id) };
    day = waitUntil(day, ({ stage }) => stage === 2);
    day = walkTo(day, { floor: 0, ...AFTER_STAIRS });
    day = { ...day, player: { floor: 1, ...AFTER_STAIRS } };
    day = tick(act(walkTo(day, CHAI)), 1800);
    expect(day.confidence).toBe(3);
    day = walkTo(day, { floor: 1, ...AFTER_STAIRS });
    day = { ...day, player: { floor: 0, ...AFTER_STAIRS } };
    day = walkTo(day, ROUND_PLACES[2].stand);
    expect(day.clockMs).toBeLessThan(63_000);
  });
});

describe('people in the corridors', () => {
  it('hold you for 3 seconds, and only once', () => {
    const chatter = CHATTERS.find(({ id }) => id === 'uncle')!;
    const met = tick({ ...start(), player: { floor: 0, ...chatter.from } }, 10);
    expect(met.busy?.kind).toBe('chat');
    expect(tick(met, 2900, { x: 1, y: 0 }).player).toEqual(met.player);
    expect(tick(met, 3500).busy).toBeUndefined();
  });

  it('always leave a way around their circles', () => {
    const legs = [
      [1, ENTRANCE, { floor: 0, ...AFTER_STAIRS }], [1, { floor: 1, ...AFTER_STAIRS }, CLERK], [1, { floor: 0, ...AFTER_STAIRS }, ROUND_PLACES[1].stand],
      [2, ROUND_PLACES[1].stand, { floor: 0, ...AFTER_STAIRS }], [2, { floor: 1, ...AFTER_STAIRS }, CHAI], [2, { floor: 0, ...AFTER_STAIRS }, ROUND_PLACES[2].stand],
      [3, ROUND_PLACES[2].stand, ROUND_PLACES[3].stand],
    ] as const;
    for (const [stage, from, to] of legs) {
      for (const clock of [0, 1300, 2600, 3900, 5200]) {
        const circles = CHATTERS.filter((each) => each.floor === from.floor && (each.stages as readonly number[]).includes(stage)).map((each) => chatterAt(each, clock));
        const isOpen = (x: number, y: number) => fits(from.floor, { x, y }) && circles.every((at) => Math.hypot((x - at.x) / CIRCLE.across, (y - at.y) / CIRCLE.down) >= 1);
        const seen = new Set<string>();
        const waiting: [number, number][] = [[from.x, from.y]];
        let isThere = false;
        for (let next = waiting.pop(); next && !isThere; next = waiting.pop()) {
          const [x, y] = next;
          if (seen.has(`${x}:${y}`) || !isOpen(x, y)) continue;
          seen.add(`${x}:${y}`);
          isThere = Math.hypot(x - to.x, y - to.y) < 15;
          waiting.push([x + 10, y], [x - 10, y], [x, y + 10], [x, y - 10]);
        }
        expect(isThere, `stage ${stage} at ${clock}`).toBe(true);
      }
    }
  });

  it('stay out of Demo Mode', () => {
    expect(chattersNow(start(3, true))).toEqual([]);
  });

  it('have short names and lines', () => {
    for (const { name, line } of CHATTERS) {
      expect(name.length).toBeLessThanOrEqual(16);
      expect(line.length).toBeLessThanOrEqual(52);
    }
  });
});

/** Plays a whole day by the shortest way, into everyone's circles, or along the arrows. Stands still for `pauseMs` as each stage begins. Answers `thinkMs` after each question, and makes `mistakes` in round 1. */
function playWell(day: Day, { thinkMs = 4000, mistakes = 0, dawdleMs = 0, stopAt = 0, pauseMs = 0, followsArrows = false } = {}): { end: Day; seconds: number } {
  let ms = 0;
  let arrows: Point[] = [];
  while (day.status === 'playing' && day.stage !== stopAt && ms < 300_000) {
    if (day.phase === 'walking' && day.phaseMs < pauseMs) {
      day = tick(day, 10);
    } else if (day.phase === 'walking') {
      const isHere = nearby(day) !== undefined && (!day.hasCard || distance(day.player, goalOf(day)) < 30);
      if (followsArrows && !isHere && ms % 100 === 0) arrows = wayToGoal(day, 2);
      if (isHere && day.clockMs >= day.callMs + (day.hasCard ? Math.min(dawdleMs, day.lastCallMs - day.callMs) : -Infinity)) day = act(day);
      day = tick(day, 10, isHere || day.phase !== 'walking' ? undefined : towards(day, goalOf(day), followsArrows && arrows.length > 0 ? arrows : undefined));
    } else {
      day = tick(day, 10);
    }
    ms += 10;
    if (day.phase === 'talking' && isSilent(day)) day = speak(day);
    if (day.phase !== 'asking' || day.phaseMs < thinkMs) continue;
    const { plan, stage, questionIndex } = day;
    const isGood = stage === 3 || questionIndex >= mistakes;
    day = answer(
      day,
      stage === 1
        ? plan.resume[questionIndex]!.answers.findIndex((option) => option.isGood === isGood)
        : plan.hr[questionIndex]!.answers.findIndex(({ pleases }) => pleases === moodNow(day)),
    );
  }
  return { end: day, seconds: ms / 1000 };
}

describe('the whole day', () => {
  it('is won by a perfect run, with the top score, even after a chat with everyone on the way', () => {
    const { end } = playWell(start());
    expect(end.status).toBe('won');
    expect(score(end)).toBe(1000);
    expect(titleFor(end)).toBe('placed');
  });

  it('lasts 100 to 150 seconds when won', () => {
    // From someone who mashes the keys to someone who always waits until the last moment, and sits down at the last call.
    for (const thinkMs of [1000, 4000, 7000, 8000]) {
      for (const dawdleMs of [0, 12_000, 60_000]) {
        for (let seed = 1; seed <= 6; seed++) {
          const { end, seconds } = playWell(start(1, false, seed), { thinkMs, dawdleMs });
          expect(end.status, `${thinkMs} ${dawdleMs} ${seed}`).toBe('won');
          expect(seconds).toBeGreaterThanOrEqual(100);
          expect(seconds).toBeLessThanOrEqual(150);
        }
      }
    }
  });

  it('leads around everyone for a player who follows the arrows', () => {
    for (const seed of [1, 2]) {
      for (const pauseMs of [0, 1700, 3300]) {
        const { end } = playWell(start(1, false, seed), { followsArrows: true, pauseMs });
        expect(end.met, `${seed} ${pauseMs}`).toEqual([]);
        expect(end.status).toBe('won');
      }
    }
  });

  it('gives time to read the card for 4 seconds before each walk, even after slow answers', () => {
    for (const thinkMs of [3000, 6500]) {
      for (const seed of [1, 2]) {
        expect(playWell(start(1, false, seed), { followsArrows: true, pauseMs: 4000, thinkMs }).end.confidence).toBe(3);
      }
    }
  });

  it('scores 400 for winning, plus 200 for each Confidence left', () => {
    expect(score(playWell(start(), { mistakes: 1 }).end)).toBe(800);
    expect(score(playWell(start(), { mistakes: 2 }).end)).toBe(600);
  });

  it('gives 100 for each stage passed when lost, and always stays between 0 and 1000', () => {
    const lostToHr = waitUntil(playWell(start(), { stopAt: 3 }).end, () => false);
    expect(lostToHr.status).toBe('lost');
    expect(score(lostToHr)).toBe(200);
    expect(titleFor(lostToHr)).toBe('lostToHr');
  });

  it('is lost by doing nothing, standing or sitting, and never gets stuck', () => {
    for (const stage of [1, 2, 3] as const) {
      for (const day of [start(stage), sitDown({ ...start(stage), confidence: 2 })]) {
        const end = waitUntil(day, () => false);
        expect(end.status).toBe('lost');
        expect(end.stage).toBe(stage);
        expect(score(end)).toBe(0);
        expect(titleFor(end)).toBe(stage === 3 ? 'lostToHr' : 'lostEarly');
      }
    }
  });

  it('plays only one stage in Demo Mode, for about 30 seconds', () => {
    for (const thinkMs of [3500, 5000]) {
      const { end, seconds } = playWell(start(3, true), { thinkMs });
      expect(end.status).toBe('won');
      expect(end.stagesPassed).toBe(1);
      expect(seconds).toBeGreaterThan(24);
      expect(seconds).toBeLessThan(36);
    }
  });

  it('ignores everything after the end', () => {
    const { end } = playWell(start());
    expect(act(speak(answer(tick(end, 1000), 0)))).toBe(end);
  });
});

describe('the questions', () => {
  it('has at least 10 for each round', () => {
    expect(RESUME_QUESTIONS.length).toBeGreaterThanOrEqual(10);
    expect(HR_QUESTIONS.length).toBeGreaterThanOrEqual(10);
  });

  it('never repeats one in the same Day', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { resume, hr } = start(1, false, seed).plan;
      expect(new Set(resume.map(({ question }) => question)).size).toBe(2);
      expect(new Set(hr.map(({ question }) => question)).size).toBe(3);
    }
  });

  it.each(RESUME_QUESTIONS)('"$question" has one good answer', ({ answers }) => {
    expect(answers).toHaveLength(3);
    expect(answers.filter(({ isGood }) => isGood)).toHaveLength(1);
  });

  it.each(HR_QUESTIONS)('"$question" has one good answer for each mood', ({ answers }) => {
    expect(answers.map(({ pleases }) => pleases).sort()).toEqual([...MOODS].sort());
  });

  it('has a line for every point the player must make', () => {
    expect(POINTS.length).toBeGreaterThanOrEqual(3);
  });

  it('fits everything on screen', () => {
    const answers = [
      ...RESUME_QUESTIONS.flatMap((question) => question.answers.map(({ text }) => text)),
      ...HR_QUESTIONS.flatMap((question) => question.answers.map(({ text }) => text)),
    ];
    const spoken = [
      ...[...RESUME_QUESTIONS, ...HR_QUESTIONS].map(({ question }) => question),
      ...RESUME_QUESTIONS.flatMap((question) => question.answers.map(({ reaction }) => reaction)),
      ...HR_QUESTIONS.flatMap((question) => question.answers.flatMap(({ happy, unhappy }) => [happy, unhappy])),
      ...NO_ANSWER,
    ];
    // The most letters each box has room for.
    const tooLong = (lines: readonly string[], most: number) => lines.filter((line) => line.length > most);
    expect(tooLong(answers, 55)).toEqual([]);
    expect(tooLong(spoken, 70)).toEqual([]);
    expect(tooLong(TOPICS, 45)).toEqual([]);
    expect(tooLong(POINTS, 28)).toEqual([]);
    expect(tooLong(SPEAKERS.flatMap(({ shouts }) => shouts), 14)).toEqual([]);
  });
});
