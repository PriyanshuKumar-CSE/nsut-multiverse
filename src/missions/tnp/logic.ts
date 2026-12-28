// The rules of the Mission. No Phaser here, so they can be tested without opening the game.

import type { Stage } from '../../core/mission';
import {
  HR_QUESTIONS,
  MOODS,
  NO_ANSWER,
  RESUME_QUESTIONS,
  type HrQuestion,
  type Mood,
  type ResumeQuestion,
} from './questions';

export const FULL_CONFIDENCE = 3;
const QUESTIONS_PER_ROUND = 4;
export const POINTS_NEEDED = 4;

const INTRO_MS = 4500;
const REACTION_MS = 3500;
/** How long the player has to answer in each question round. */
const ANSWER_MS = { 1: 7000, 3: 8000 } as const;
/** Controls wake up this long after a phase begins, so a tap meant for the last one does nothing. */
const WAKE_MS = 1000;

const DISCUSSION_MS = 40_000;
const SILENCE_MS = 1200;
/** Time between silences, chosen at random. */
const TALKING_MS = { least: 5200, most: 6600 } as const;
/** A silence still counts this long after it ends, because fingers are slow. */
const LATE_MS = 250;
/** After an interruption everyone stares, and pressing does nothing until this ends or a silence starts. */
const STARE_MS = 1000;

/** When the HR's mood changes, in the questions where it does. */
const MOOD_CHANGE_MS = 3000;
/** An answer for the old mood still works this long after a change. */
const OLD_MOOD_MS = 600;

/** Everything decided by chance, chosen before the Interview starts. */
export interface Plan {
  readonly resume: readonly ResumeQuestion[];
  readonly hr: readonly HrQuestion[];
  /** The HR's mood in each question, and the one it changes to, if any. */
  readonly moods: readonly { readonly first: Mood; readonly then?: Mood }[];
  readonly noAnswer: readonly string[];
  /** When each silence starts in the discussion, in milliseconds. */
  readonly silences: readonly number[];
}

export interface Reply {
  readonly isGood: boolean;
  readonly line: string;
  /** Which answer the player chose, if any. */
  readonly chosen?: number;
}

/** One attempt at the Mission. Nothing here is changed: each rule returns a new Interview. */
export interface Interview {
  readonly plan: Plan;
  readonly oneStageOnly: boolean;
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  readonly stagesPassed: number;
  readonly phase: 'intro' | 'asking' | 'talking' | 'reacting';
  /** Milliseconds since this phase began. */
  readonly phaseMs: number;
  /** Carries through all three stages. */
  readonly confidence: number;
  readonly questionIndex: number;
  /** Made in the discussion. */
  readonly points: number;
  /** The last silence the player spoke in. Each one gives only one point. */
  readonly usedSilence?: number;
  /** When the player last interrupted, in the same time as `phaseMs`. */
  readonly interruptedAt?: number;
  /** What the HR says while reacting. */
  readonly reply?: Reply;
}

type Random = () => number;

export function newInterview(stage: Stage, oneStageOnly: boolean, random: Random): Interview {
  return {
    plan: {
      resume: pickQuestions(RESUME_QUESTIONS, random),
      hr: pickQuestions(HR_QUESTIONS, random),
      moods: planMoods(random),
      noAnswer: shuffle(NO_ANSWER, random),
      silences: planSilences(random),
    },
    oneStageOnly,
    status: 'playing',
    stage,
    stagesPassed: 0,
    phase: 'intro',
    phaseMs: 0,
    confidence: FULL_CONFIDENCE,
    questionIndex: 0,
    points: 0,
  };
}

/** Lets time pass. */
export function tick(interview: Interview, ms: number): Interview {
  if (interview.status !== 'playing') return interview;
  const phaseMs = interview.phaseMs + ms;
  const limit = phaseLimit(interview);
  // Only past the limit, so doing something at the very last moment still counts.
  if (phaseMs <= limit) return { ...interview, phaseMs };
  return tick(timeUp(interview), phaseMs - limit);
}

/** How long the current phase can last, in milliseconds. */
export function phaseLimit({ phase, stage }: Interview): number {
  if (phase === 'intro') return INTRO_MS;
  if (phase === 'reacting') return REACTION_MS;
  if (phase === 'talking') return DISCUSSION_MS;
  return stage === 1 ? ANSWER_MS[1] : ANSWER_MS[3];
}

function timeUp(interview: Interview): Interview {
  if (interview.phase === 'intro') return startPhase(interview, interview.stage === 2 ? 'talking' : 'asking');
  if (interview.phase === 'asking') {
    const { noAnswer } = interview.plan;
    const line = noAnswer[interview.questionIndex % noAnswer.length] ?? '';
    return replyTo(interview, { isGood: false, line });
  }
  if (interview.phase === 'talking') {
    return react(interview, { isGood: false, line: 'Time! We heard everyone. Except you.' });
  }
  return moveOn(interview);
}

/** False just after a phase begins. The answers aren't shown until this is true. */
export function isAwake({ phaseMs }: Interview): boolean {
  return phaseMs >= WAKE_MS;
}

/** The question being asked, in either question round. */
export function currentQuestion({ stage, plan, questionIndex }: Interview): ResumeQuestion | HrQuestion | undefined {
  return (stage === 1 ? plan.resume : plan.hr)[questionIndex];
}

/** Answers the current question. */
export function answer(interview: Interview, chosen: number): Interview {
  const { phase, phaseMs, plan, questionIndex, stage } = interview;
  if (phase !== 'asking' || !isAwake(interview)) return interview;

  if (stage === 1) {
    const option = plan.resume[questionIndex]?.answers[chosen];
    if (!option) return interview;
    return replyTo(interview, { isGood: option.isGood, line: option.reaction, chosen });
  }
  const option = plan.hr[questionIndex]?.answers[chosen];
  if (!option) return interview;
  const isGood = option.pleases === moodNow(interview) || option.pleases === moodAt(interview, phaseMs - OLD_MOOD_MS);
  return replyTo(interview, { isGood, line: isGood ? option.happy : option.unhappy, chosen });
}

/** A bad reply costs 1 Confidence. */
function replyTo(interview: Interview, reply: Reply): Interview {
  return react(reply.isGood ? interview : loseConfidence(interview), reply);
}

/** The mood an answer must suit in round 3. */
export function moodNow(interview: Interview): Mood {
  return moodAt(interview, interview.phaseMs);
}

/** True once the HR's mood has changed in this question. */
export function hasMoodChanged(interview: Interview): boolean {
  const { stage, phase, plan, questionIndex } = interview;
  return stage === 3 && phase === 'asking' && moodNow(interview) !== plan.moods[questionIndex]?.first;
}

function moodAt({ plan, questionIndex }: Interview, ms: number): Mood {
  const { first, then } = plan.moods[questionIndex]!;
  return then && ms >= MOOD_CHANGE_MS ? then : first;
}

/** True while nobody is talking, which is the time to speak. */
export function isSilent({ phase, phaseMs, plan }: Interview): boolean {
  return phase === 'talking' && plan.silences.some((start) => phaseMs >= start && phaseMs < start + SILENCE_MS);
}

/** True just after an interruption. */
export function isStaring(interview: Interview): boolean {
  const { phase, phaseMs, interruptedAt } = interview;
  if (phase !== 'talking' || interruptedAt === undefined || isSilent(interview)) return false;
  return phaseMs < interruptedAt + STARE_MS;
}

/** Speaks in the discussion: a point in a silence, an interruption at any other time. */
export function speak(interview: Interview): Interview {
  const { phase, phaseMs, plan, usedSilence } = interview;
  if (phase !== 'talking' || !isAwake(interview) || isStaring(interview)) return interview;

  const silence = plan.silences.find((start) => phaseMs >= start && phaseMs <= start + SILENCE_MS + LATE_MS);
  if (silence === undefined) {
    const after = { ...loseConfidence(interview), interruptedAt: phaseMs };
    if (after.confidence > 0) return after;
    return react(after, { isGood: false, line: 'You interrupted everyone. Even yourself.' });
  }
  if (silence === usedSilence) return interview;

  const after = { ...interview, points: interview.points + 1, usedSilence: silence };
  if (after.points < POINTS_NEEDED) return after;
  return react(after, { isGood: true, line: 'Done! Nobody knows what you meant. Perfect.' });
}

function startPhase(interview: Interview, phase: Interview['phase']): Interview {
  return { ...interview, phase, phaseMs: 0 };
}

function loseConfidence(interview: Interview): Interview {
  return { ...interview, confidence: interview.confidence - 1 };
}

function react(interview: Interview, reply: Reply): Interview {
  return { ...startPhase(interview, 'reacting'), reply };
}

/** After a reaction: the next question, the next stage, or the end. */
function moveOn(interview: Interview): Interview {
  if (interview.confidence === 0) return { ...interview, status: 'lost' };
  if (interview.stage === 2) {
    return interview.points < POINTS_NEEDED ? { ...interview, status: 'lost' } : passStage(interview);
  }
  const questionIndex = interview.questionIndex + 1;
  if (questionIndex < QUESTIONS_PER_ROUND) return startPhase({ ...interview, questionIndex }, 'asking');
  return passStage(interview);
}

function passStage(interview: Interview): Interview {
  const passed = { ...interview, stagesPassed: interview.stagesPassed + 1 };
  if (interview.oneStageOnly || interview.stage === 3) return { ...passed, status: 'won' };
  return startPhase({ ...passed, stage: interview.stage === 1 ? 2 : 3, questionIndex: 0 }, 'intro');
}

/** Every mood appears once, then it changes during the last two questions. */
function planMoods(random: Random): Plan['moods'] {
  const [a, b, c] = shuffle(MOODS, random) as [Mood, Mood, Mood];
  return [{ first: a }, { first: b }, { first: c, then: a }, { first: b, then: c }];
}

function planSilences(random: Random): number[] {
  const silences: number[] = [];
  const nextStart = (after: number) => after + TALKING_MS.least + random() * (TALKING_MS.most - TALKING_MS.least);
  for (let start = nextStart(0); start + SILENCE_MS <= DISCUSSION_MS; start = nextStart(start + SILENCE_MS)) {
    silences.push(start);
  }
  return silences;
}

/** Picks different questions, with their answers in a random order. */
function pickQuestions<Q extends { readonly answers: readonly unknown[] }>(questions: readonly Q[], random: Random): Q[] {
  return shuffle(questions, random)
    .slice(0, QUESTIONS_PER_ROUND)
    .map((question) => ({ ...question, answers: shuffle(question.answers, random) }));
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, place: random() }))
    .sort((a, b) => a.place - b.place)
    .map(({ item }) => item);
}

/** Winning gives 400, plus 200 for each Confidence left. Losing gives 100 for each stage passed. */
export function score({ status, confidence, stagesPassed }: Interview): number {
  return status === 'won' ? 400 + 200 * confidence : 100 * stagesPassed;
}

/** Which of the Titles in index.ts the player earned. */
export function titleFor({ status, stage }: Interview): 'placed' | 'lostToHr' | 'lostEarly' {
  if (status === 'won') return 'placed';
  return stage === 3 ? 'lostToHr' : 'lostEarly';
}
