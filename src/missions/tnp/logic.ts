// The rules of the Mission. No Phaser here, so they can be tested without opening the game.

import type { Stage } from '../../core/mission';
import { CHATTERS, isInCircle, type Chatter } from './chatters';
import { AFTER_STAIRS, CHAI, CLERK, DEMO_START, ENTRANCE, ROUND_PLACES, distance, fits, isOnStairs, pathTo, type Place, type Point } from './map';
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
export const POINTS_NEEDED = 3;
const QUESTIONS = { 1: 2, 3: 3 } as const;

/** In pixels a second. */
const SPEED = 235;
/** Long waits are walked in steps this short, so that nobody walks through a wall. */
const LONGEST_STEP_MS = 40;
/** How far the edge of a doorway can push the player over, in pixels. */
const CORNER_HELP = 28;
/** The arrows stay this far out of a circle, as a part of its size. */
const KEEP_AWAY = 1.25;
/** How close the player must be to use something. */
const REACH = 72;
export const BUSY_MS = { chat: 3000, card: 2200, chai: 1800 } as const;

// The whole day runs by one clock. A round can't start before its call, so rushing never wins in under 100 seconds.
// It can't start after its last call, so no win takes over 150.
const CALL_MS = { 1: 32_000, 2: 63_000, 3: 92_000 } as const;
const LAST_CALL_MS = { 1: 42_000, 2: 76_000, 3: 116_000 } as const;
/** After a slow round, there is still this long to walk to the next one before the call. */
const WALK_MS = { 1: 0, 2: 10_000, 3: 9_000 } as const;
/** There is always at least this long between the two calls. */
const BETWEEN_CALLS_MS = 3000;
const DEMO = { call: 6_000, lastCall: 20_000 } as const;

const REACTION_MS = 3000;
/** How long the player has to answer in each question round. */
const ANSWER_MS = { 1: 7000, 3: 8000 } as const;
/** Controls wake up this long after a phase begins, so a tap meant for the last one does nothing. */
const WAKE_MS = 1000;

const DISCUSSION_MS = 26_500;
const SILENCE_MS = 1200;
/** Time between silences, chosen at random. */
const TALKING_MS = { least: 4200, most: 5400 } as const;
/** A silence still counts this long after it ends, because fingers are slow. */
const LATE_MS = 250;
/** After an interruption everyone stares, and pressing does nothing until this ends or a silence starts. */
const STARE_MS = 1000;

/** When the HR's mood changes, in the questions where it does. */
const MOOD_CHANGE_MS = 3000;
/** An answer for the old mood still works this long after a change. */
const OLD_MOOD_MS = 600;

/** Everything decided by chance, chosen before the day starts. */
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

/** Something that keeps the player standing still for a moment. */
export interface Busy {
  readonly kind: keyof typeof BUSY_MS;
  readonly msLeft: number;
  /** Who is talking, in a chat. */
  readonly chatter?: Chatter;
}

/** One attempt at the Mission. Nothing here is changed: each rule returns a new Day. */
export interface Day {
  readonly plan: Plan;
  readonly oneStageOnly: boolean;
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  readonly stagesPassed: number;
  /** Milliseconds since the start. */
  readonly clockMs: number;
  readonly phase: 'walking' | 'asking' | 'talking' | 'reacting';
  /** Milliseconds since this phase began. */
  readonly phaseMs: number;
  /** Carries through all three stages. */
  readonly confidence: number;

  // Walking.
  readonly player: Place;
  /** On the clock: when the player's name is called, and the last time it is. */
  readonly callMs: number;
  readonly lastCallMs: number;
  /** The player wasn't there when their name was called, in this stage. */
  readonly wasLate: boolean;
  /** Nobody waits for ever. */
  readonly isStruckOff: boolean;
  readonly hasCard: boolean;
  /** One glass a day. */
  readonly hadChai: boolean;
  readonly busy?: Busy;
  /** Who has already had their chat. */
  readonly met: readonly string[];

  // In a round.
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
const STILL: Point = { x: 0, y: 0 };

export function newDay(stage: Stage, oneStageOnly: boolean, random: Random): Day {
  return {
    plan: {
      resume: pickQuestions(RESUME_QUESTIONS, QUESTIONS[1], random),
      hr: pickQuestions(HR_QUESTIONS, QUESTIONS[3], random),
      moods: planMoods(random),
      noAnswer: shuffle(NO_ANSWER, random),
      silences: planSilences(random),
    },
    oneStageOnly,
    status: 'playing',
    stage,
    stagesPassed: 0,
    clockMs: 0,
    phase: 'walking',
    phaseMs: 0,
    confidence: FULL_CONFIDENCE,
    player: stage === 1 ? ENTRANCE : stage === 2 ? { ...ROUND_PLACES[1].stand } : DEMO_START,
    callMs: oneStageOnly ? DEMO.call : CALL_MS[stage],
    lastCallMs: oneStageOnly ? DEMO.lastCall : LAST_CALL_MS[stage],
    wasLate: false,
    isStruckOff: false,
    hasCard: stage > 1,
    hadChai: false,
    met: [],
    questionIndex: 0,
    points: 0,
  };
}

/** Lets time pass. `push` is where the player walks, from 0 to 1 each way. */
export function tick(day: Day, ms: number, push: Point = STILL): Day {
  if (day.status !== 'playing' || ms <= 0) return day;
  if (day.phase === 'walking') {
    const step = Math.min(ms, LONGEST_STEP_MS);
    return tick(walk(day, step, push), ms - step, push);
  }
  const left = phaseLimit(day) - day.phaseMs;
  // Only past the limit, so doing something at the very last moment still counts.
  if (ms <= left) return pass(day, ms);
  return tick(timeUp(pass(day, left)), ms - left, push);
}

const pass = (day: Day, ms: number): Day => ({ ...day, clockMs: day.clockMs + ms, phaseMs: day.phaseMs + ms });

// ---- Walking ----

function walk(before: Day, ms: number, push: Point): Day {
  let day = pass(before, ms);
  day = day.busy ? keepBusy(day, ms) : meet({ ...day, player: step(day.player, push, ms) });
  if (day.clockMs > day.lastCallMs) return { ...day, status: 'lost', isStruckOff: true };
  const isCalledNow = before.clockMs <= day.callMs && day.clockMs > day.callMs;
  if (!isCalledNow || isAtSeat(day)) return day;
  const late = { ...loseConfidence(day), wasLate: true };
  return late.confidence > 0 ? late : { ...late, status: 'lost', isStruckOff: true };
}

/** One step, sliding along whatever is in the way. */
function step(from: Place, push: Point, ms: number): Place {
  const length = Math.hypot(push.x, push.y);
  if (length === 0) return from;
  const far = (Math.min(1, length) * SPEED * ms) / 1000;
  const [x, y] = [(push.x / length) * far, (push.y / length) * far];
  const sideways = { ...from, x: from.x + x };
  const across = fits(from.floor, sideways) ? sideways : from;
  const onwards = { ...across, y: across.y + y };
  let to = fits(from.floor, onwards) ? onwards : across;
  if (distance(from, to) < far * 0.5) to = roundCorner(from, { x, y }, far) ?? to;
  return isOnStairs(to) ? { ...AFTER_STAIRS, floor: to.floor === 0 ? 1 : 0 } : to;
}

/** Walking into the edge of a doorway moves the player over a little, so that they get through. */
function roundCorner(from: Place, { x, y }: Point, far: number): Place | undefined {
  const isAcross = Math.abs(x) > Math.abs(y);
  const moved = (over: number, ahead: number): Place =>
    isAcross ? { ...from, x: from.x + Math.sign(x) * ahead, y: from.y + over } : { ...from, x: from.x + over, y: from.y + Math.sign(y) * ahead };
  for (let over = 4; over <= CORNER_HELP; over += 4) {
    for (const way of [over, -over]) {
      const to = moved(Math.sign(way) * Math.min(far, over), 0);
      if (fits(from.floor, moved(way, 4)) && fits(from.floor, to)) return to;
    }
  }
  return undefined;
}

/** People who would stop the player now. */
export const chattersNow = ({ stage, oneStageOnly, met }: Day): readonly Chatter[] =>
  oneStageOnly ? [] : CHATTERS.filter(({ id, stages }) => stages.includes(stage) && !met.includes(id));

function meet(day: Day): Day {
  const chatter = chattersNow(day).find((each) => isInCircle(each, day.clockMs, day.player));
  return chatter ? { ...day, met: [...day.met, chatter.id], busy: { kind: 'chat', msLeft: BUSY_MS.chat, chatter } } : day;
}

function keepBusy(day: Day, ms: number): Day {
  const { kind, msLeft } = day.busy!;
  if (msLeft > ms) return { ...day, busy: { ...day.busy!, msLeft: msLeft - ms } };
  const free = { ...day, busy: undefined };
  if (kind === 'card') return { ...free, hasCard: true };
  if (kind === 'chai') return { ...free, hadChai: true, confidence: Math.min(FULL_CONFIDENCE, day.confidence + 1) };
  return free;
}

const isNear = ({ player }: Day, place: Place): boolean => player.floor === place.floor && distance(player, place) <= REACH;
/** Next to the seat for this stage's round, with everything needed. */
const isAtSeat = (day: Day): boolean => day.hasCard && isNear(day, ROUND_PLACES[day.stage].stand);

/** True once the player's name has been called, in this stage. */
export const isCalled = ({ clockMs, callMs }: Day): boolean => clockMs >= callMs;

/** What the player can use from here. */
export function nearby(day: Day): 'card' | 'chai' | 'seat' | undefined {
  if (day.phase !== 'walking' || day.busy) return undefined;
  if (!day.hasCard && isNear(day, CLERK)) return 'card';
  if (canHaveChai(day) && isNear(day, CHAI)) return 'chai';
  return isAtSeat(day) ? 'seat' : undefined;
}
/** The stall is closed before the last round: there would be no time to drink it. */
export const canHaveChai = ({ stage, hadChai, confidence }: Day): boolean => stage < 3 && !hadChai && confidence < FULL_CONFIDENCE;

/** Uses whatever is nearby: takes the ID card or the chai, or sits down for the round. */
export function act(day: Day): Day {
  const thing = day.status === 'playing' ? nearby(day) : undefined;
  if (!thing) return day;
  if (thing !== 'seat') return { ...day, busy: { kind: thing, msLeft: BUSY_MS[thing] } };
  return isCalled(day) ? startPhase({ ...day, questionIndex: 0 }, day.stage === 2 ? 'talking' : 'asking') : day;
}

/** Where to go next. */
export const goalOf = ({ stage, hasCard }: Day): Place => (hasCard ? ROUND_PLACES[stage].stand : CLERK);

/** Spots along the way to the goal. It goes around people's circles, if there is room. */
export function wayToGoal(day: Day, most: number): Point[] {
  const { player, clockMs } = day;
  const chatters = chattersNow(day).filter(({ floor }) => floor === player.floor);
  const isBlocked = (spot: Point) => chatters.some((each) => isInCircle(each, clockMs, { ...player, ...spot }, KEEP_AWAY));
  const around = chatters.length > 0 ? pathTo(player, goalOf(day), most, isBlocked) : [];
  return around.length > 0 ? around : pathTo(player, goalOf(day), most);
}

// ---- Rounds ----

/** How long the current round phase can last, in milliseconds. */
export function phaseLimit({ phase, stage }: Day): number {
  if (phase === 'walking') return Infinity;
  if (phase === 'reacting') return REACTION_MS;
  if (phase === 'talking') return DISCUSSION_MS;
  return stage === 1 ? ANSWER_MS[1] : ANSWER_MS[3];
}

function timeUp(day: Day): Day {
  if (day.phase === 'asking') {
    const { noAnswer } = day.plan;
    const line = noAnswer[day.questionIndex % noAnswer.length] ?? '';
    return replyTo(day, { isGood: false, line });
  }
  if (day.phase === 'talking') {
    return react(day, { isGood: false, line: 'Time! We heard everyone. Except you.' });
  }
  return moveOn(day);
}

/** False just after a phase begins. The answers aren't shown until this is true. */
export function isAwake({ phaseMs }: Day): boolean {
  return phaseMs >= WAKE_MS;
}

/** The question being asked, in either question round. */
export function currentQuestion({ stage, plan, questionIndex }: Day): ResumeQuestion | HrQuestion | undefined {
  return (stage === 1 ? plan.resume : plan.hr)[questionIndex];
}

/** Answers the current question. */
export function answer(day: Day, chosen: number): Day {
  const { phase, phaseMs, plan, questionIndex, stage } = day;
  if (phase !== 'asking' || !isAwake(day)) return day;

  if (stage === 1) {
    const option = plan.resume[questionIndex]?.answers[chosen];
    if (!option) return day;
    return replyTo(day, { isGood: option.isGood, line: option.reaction, chosen });
  }
  const option = plan.hr[questionIndex]?.answers[chosen];
  if (!option) return day;
  const isGood = option.pleases === moodNow(day) || option.pleases === moodAt(day, phaseMs - OLD_MOOD_MS);
  return replyTo(day, { isGood, line: isGood ? option.happy : option.unhappy, chosen });
}

/** A bad reply costs 1 Confidence. */
function replyTo(day: Day, reply: Reply): Day {
  return react(reply.isGood ? day : loseConfidence(day), reply);
}

/** The mood an answer must suit in round 3. */
export function moodNow(day: Day): Mood {
  return moodAt(day, day.phaseMs);
}

/** True once the HR's mood has changed in this question. */
export function hasMoodChanged(day: Day): boolean {
  const { stage, phase, plan, questionIndex } = day;
  return stage === 3 && phase === 'asking' && moodNow(day) !== plan.moods[questionIndex]?.first;
}

function moodAt({ plan, questionIndex }: Day, ms: number): Mood {
  const { first, then } = plan.moods[questionIndex]!;
  return then && ms >= MOOD_CHANGE_MS ? then : first;
}

/** True while nobody is talking, which is the time to speak. */
export function isSilent({ phase, phaseMs, plan }: Day): boolean {
  return phase === 'talking' && plan.silences.some((start) => phaseMs >= start && phaseMs < start + SILENCE_MS);
}

/** True just after an interruption. */
export function isStaring(day: Day): boolean {
  const { phase, phaseMs, interruptedAt } = day;
  if (phase !== 'talking' || interruptedAt === undefined || isSilent(day)) return false;
  return phaseMs < interruptedAt + STARE_MS;
}

/** Speaks in the discussion: a point in a silence, an interruption at any other time. */
export function speak(day: Day): Day {
  const { phase, phaseMs, plan, usedSilence } = day;
  if (phase !== 'talking' || !isAwake(day) || isStaring(day)) return day;

  const silence = plan.silences.find((start) => phaseMs >= start && phaseMs <= start + SILENCE_MS + LATE_MS);
  if (silence === undefined) {
    const after = { ...loseConfidence(day), interruptedAt: phaseMs };
    if (after.confidence > 0) return after;
    return react(after, { isGood: false, line: 'You interrupted everyone. Even yourself.' });
  }
  if (silence === usedSilence) return day;

  const after = { ...day, points: day.points + 1, usedSilence: silence };
  if (after.points < POINTS_NEEDED) return after;
  return react(after, { isGood: true, line: 'Done! Nobody knows what you meant. Perfect.' });
}

function startPhase(day: Day, phase: Day['phase']): Day {
  return { ...day, phase, phaseMs: 0 };
}

function loseConfidence(day: Day): Day {
  return { ...day, confidence: day.confidence - 1 };
}

function react(day: Day, reply: Reply): Day {
  return { ...startPhase(day, 'reacting'), reply };
}

/** After a reaction: the next question, the next stage, or the end. */
function moveOn(day: Day): Day {
  if (day.confidence === 0) return { ...day, status: 'lost' };
  if (day.stage === 2) {
    return day.points < POINTS_NEEDED ? { ...day, status: 'lost' } : passStage(day);
  }
  const questionIndex = day.questionIndex + 1;
  if (questionIndex < QUESTIONS[day.stage]) return startPhase({ ...day, questionIndex }, 'asking');
  return passStage(day);
}

function passStage(day: Day): Day {
  const passed = { ...day, stagesPassed: day.stagesPassed + 1 };
  if (day.oneStageOnly || day.stage === 3) return { ...passed, status: 'won' };
  const stage = day.stage === 1 ? 2 : 3;
  const callMs = Math.min(Math.max(CALL_MS[stage], day.clockMs + WALK_MS[stage]), LAST_CALL_MS[stage] - BETWEEN_CALLS_MS);
  return startPhase({ ...passed, stage, callMs, lastCallMs: LAST_CALL_MS[stage], wasLate: false }, 'walking');
}

/** Every question starts in a new mood, and it changes during the last two. */
function planMoods(random: Random): Plan['moods'] {
  const [a, b, c] = shuffle(MOODS, random) as [Mood, Mood, Mood];
  return [{ first: a }, { first: b, then: c }, { first: c, then: a }];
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
function pickQuestions<Q extends { readonly answers: readonly unknown[] }>(questions: readonly Q[], count: number, random: Random): Q[] {
  return shuffle(questions, random)
    .slice(0, count)
    .map((question) => ({ ...question, answers: shuffle(question.answers, random) }));
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, place: random() }))
    .sort((a, b) => a.place - b.place)
    .map(({ item }) => item);
}

/** Winning gives 400, plus 200 for each Confidence left. Losing gives 100 for each stage passed. */
export function score({ status, confidence, stagesPassed }: Day): number {
  return status === 'won' ? 400 + 200 * confidence : 100 * stagesPassed;
}

/** Which of the Titles in index.ts the player earned. */
export function titleFor({ status, stage }: Day): 'placed' | 'lostToHr' | 'lostEarly' {
  if (status === 'won') return 'placed';
  return stage === 3 ? 'lostToHr' : 'lostEarly';
}
