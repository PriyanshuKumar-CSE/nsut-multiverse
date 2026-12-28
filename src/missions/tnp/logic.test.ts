import { describe, expect, it } from 'vitest';
import { answer, isSilent, moodNow, newInterview, score, speak, tick, titleFor, type Interview } from './logic';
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
  newInterview(stage, oneStageOnly, fixedRandom(seed));

/** Lets time pass in small steps, like the game does, until something is true. */
function waitUntil(interview: Interview, isReady: (now: Interview) => boolean): Interview {
  for (let steps = 0; steps < 20_000; steps++) {
    if (isReady(interview) || interview.status !== 'playing') return interview;
    interview = tick(interview, 10);
  }
  throw new Error('That never happened');
}
const untilAsked = (interview: Interview) => waitUntil(interview, ({ phase }) => phase === 'asking');

function answerResume(interview: Interview, isGood: boolean): Interview {
  const asked = tick(untilAsked(interview), 1000);
  const answers = asked.plan.resume[asked.questionIndex]!.answers;
  return answer(asked, answers.findIndex((option) => option.isGood === isGood));
}

describe('the resume round', () => {
  it('introduces itself, then asks', () => {
    expect(start().phase).toBe('intro');
    expect(untilAsked(start()).questionIndex).toBe(0);
  });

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

  it('is passed with 2 bad answers out of 4, and Confidence carries on', () => {
    let interview = start();
    for (const isGood of [false, true, false, true]) interview = answerResume(interview, isGood);
    interview = waitUntil(interview, ({ stage }) => stage === 2);
    expect(interview.stage).toBe(2);
    expect(interview.confidence).toBe(1);
  });

  it('is lost after 3 bad answers', () => {
    let interview = start();
    for (const isGood of [false, false, false]) interview = answerResume(interview, isGood);
    interview = waitUntil(interview, () => false);
    expect(interview.status).toBe('lost');
    expect(interview.stage).toBe(1);
  });

  it('ignores a second answer, and an answer mashed before the question can be read', () => {
    const answered = answerResume(start(), true);
    expect(answer(answered, 0)).toBe(answered);
    const justAsked = untilAsked(start());
    expect(answer(justAsked, 0)).toBe(justAsked);
  });
});

const untilTalking = (interview: Interview) => waitUntil(interview, ({ phase, phaseMs }) => phase === 'talking' && phaseMs > 1000);
const untilSilent = (interview: Interview) => waitUntil(untilTalking(interview), isSilent);
/** Waits out the current silence too, so that the next one is a new one. */
const pastSilence = (interview: Interview) => tick(waitUntil(interview, (now) => !isSilent(now)), 300);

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
    const justStarted = waitUntil(start(2), ({ phase }) => phase === 'talking');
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
    const last = { ...untilTalking(start(2)), points: 3 };
    // The last silence, its 1200 ms, and the 250 ms after it.
    const lastMoment = tick(last, last.plan.silences.at(-1)! + 1450 - last.phaseMs);
    expect(waitUntil(speak(lastMoment), ({ stage }) => stage === 3).stage).toBe(3);
  });

  it('does not punish mashing twice for one mistake', () => {
    let interview = speak(untilTalking(start(2)));
    for (let press = 0; press < 9; press++) interview = speak(tick(interview, 100));
    expect(interview.confidence).toBe(2);
  });

  it('is passed as soon as 4 points are made', () => {
    let interview = start(2);
    for (let point = 0; point < 4; point++) interview = speak(untilSilent(pastSilence(untilTalking(interview))));
    expect(interview.points).toBe(4);
    expect(interview.phase).toBe('reacting');
    expect(waitUntil(interview, ({ stage }) => stage === 3).stage).toBe(3);
  });

  it('is lost with only 3 points, even with full Confidence', () => {
    let interview = start(2);
    for (let point = 0; point < 3; point++) interview = speak(untilSilent(pastSilence(untilTalking(interview))));
    interview = waitUntil(interview, () => false);
    expect(interview.status).toBe('lost');
    expect(interview.confidence).toBe(3);
  });

  it('is lost after 3 interruptions', () => {
    let interview = untilTalking(start(2));
    for (let mistake = 0; mistake < 3; mistake++) {
      interview = tick(speak(waitUntil(interview, (now) => !isSilent(now))), 1100);
    }
    expect(interview.confidence).toBe(0);
    expect(waitUntil(interview, () => false).status).toBe('lost');
  });

  it('always has at least 5 silences in its 40 seconds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { silences } = start(2, false, seed).plan;
      expect(silences.length).toBeGreaterThanOrEqual(5);
      expect(silences.at(-1)! + 1200).toBeLessThanOrEqual(40_000);
    }
  });
});

/** Waits this long, then gives the answer for a mood. */
function answerHr(interview: Interview, waitMs: number, choose: (now: Interview) => Mood): Interview {
  const asked = tick(untilAsked(interview), waitMs);
  const { answers } = asked.plan.hr[asked.questionIndex]!;
  return answer(
    asked,
    answers.findIndex(({ pleases }) => pleases === choose(asked)),
  );
}
const reactionTo = (interview: Interview) => waitUntil(interview, ({ phase }) => phase !== 'reacting');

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
    let interview = start(3);
    const seen = new Set<Mood>();
    for (let question = 0; question < 3; question++) {
      seen.add(moodNow(untilAsked(interview)));
      interview = reactionTo(answerHr(interview, 1000, moodNow));
    }
    expect(seen.size).toBe(3);
  });

  it('changes to another mood 3 seconds into the last two questions only', () => {
    let interview = start(3);
    const changes: boolean[] = [];
    for (let question = 0; question < 4; question++) {
      const asked = untilAsked(interview);
      changes.push(moodNow(tick(asked, 2900)) !== moodNow(tick(asked, 3100)));
      interview = reactionTo(answerHr(interview, 1000, moodNow));
    }
    expect(changes).toEqual([false, false, true, true]);
  });

  it('forgives an answer for the old mood until 600 ms after a change', () => {
    let interview = start(3);
    for (let question = 0; question < 2; question++) interview = reactionTo(answerHr(interview, 1000, moodNow));
    const oldMood = moodNow(untilAsked(interview));
    expect(answerHr(interview, 3500, () => oldMood).reply?.isGood).toBe(true);
    expect(answerHr(interview, 3700, () => oldMood).reply?.isGood).toBe(false);
  });

  it('is won by the last answer at the very last moment', () => {
    const last = untilAsked({ ...start(3), questionIndex: 3, confidence: 1 });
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

/** Plays a whole Interview, answering `thinkMs` after each question and making `mistakes` in round 1. Can stop when a stage starts. */
function playWell(interview: Interview, thinkMs = 4000, mistakes = 0, stopAt?: number): { end: Interview; seconds: number } {
  let ms = 0;
  while (interview.status === 'playing' && interview.stage !== stopAt && ms < 300_000) {
    interview = tick(interview, 10);
    ms += 10;
    if (interview.phase === 'talking' && isSilent(interview)) interview = speak(interview);
    if (interview.phase !== 'asking' || interview.phaseMs < thinkMs) continue;
    const { plan, stage, questionIndex } = interview;
    const isGood = stage === 3 || questionIndex >= mistakes;
    interview = answer(
      interview,
      stage === 1
        ? plan.resume[questionIndex]!.answers.findIndex((option) => option.isGood === isGood)
        : plan.hr[questionIndex]!.answers.findIndex(({ pleases }) => pleases === moodNow(interview)),
    );
  }
  return { end: interview, seconds: ms / 1000 };
}

describe('the whole Interview', () => {
  it('is won by a perfect run, with the top score', () => {
    const { end } = playWell(start());
    expect(end.status).toBe('won');
    expect(score(end)).toBe(1000);
    expect(titleFor(end)).toBe('placed');
  });

  it('lasts 100 to 150 seconds when won', () => {
    // From a very quick reader to someone who always waits until the last second.
    for (const thinkMs of [4000, 5000, 7000]) {
      for (let seed = 1; seed <= 20; seed++) {
        const { end, seconds } = playWell(start(1, false, seed), thinkMs);
        expect(end.status).toBe('won');
        expect(seconds).toBeGreaterThanOrEqual(100);
        expect(seconds).toBeLessThanOrEqual(150);
      }
    }
  });

  it('scores 400 for winning, plus 200 for each Confidence left', () => {
    expect(score(playWell(start(), 4000, 1).end)).toBe(800);
    expect(score(playWell(start(), 4000, 2).end)).toBe(600);
  });

  it('gives 100 for each stage passed when lost, and always stays between 0 and 1000', () => {
    const lostToHr = waitUntil(playWell(start(), 4000, 0, 3).end, () => false);
    expect(lostToHr.status).toBe('lost');
    expect(score(lostToHr)).toBe(200);
    for (const mistakes of [0, 1, 2, 3, 4]) {
      const points = score(playWell(start(), 4000, mistakes).end);
      expect(points).toBeGreaterThanOrEqual(0);
      expect(points).toBeLessThanOrEqual(1000);
    }
  });

  it('is lost by doing nothing, and never gets stuck', () => {
    for (const stage of [1, 2, 3] as const) {
      const end = waitUntil(start(stage), () => false);
      expect(end.status).toBe('lost');
      expect(end.stage).toBe(stage);
      expect(score(end)).toBe(0);
      expect(titleFor(end)).toBe(stage === 3 ? 'lostToHr' : 'lostEarly');
    }
  });

  it('plays only one stage in Demo Mode', () => {
    const { end } = playWell(start(3, true));
    expect(end.status).toBe('won');
    expect(end.stagesPassed).toBe(1);
  });

  it('ignores everything after the end', () => {
    const { end } = playWell(start());
    expect(speak(answer(tick(end, 1000), 0))).toBe(end);
  });
});

describe('the questions', () => {
  it('has at least 10 for each round', () => {
    expect(RESUME_QUESTIONS.length).toBeGreaterThanOrEqual(10);
    expect(HR_QUESTIONS.length).toBeGreaterThanOrEqual(10);
  });

  it('never repeats one in the same Interview', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { resume, hr } = start(1, false, seed).plan;
      expect(new Set(resume.map(({ question }) => question)).size).toBe(4);
      expect(new Set(hr.map(({ question }) => question)).size).toBe(4);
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
    expect(POINTS).toHaveLength(4);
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
