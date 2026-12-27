import type { Stage } from './mission';

// The rules for Random Events. No Phaser here.

export const RANDOM_EVENTS = ['quiz', 'potato', 'raid'] as const;
export type RandomEvent = (typeof RANDOM_EVENTS)[number];
/** The ones that pause the Mission and change Aura. */
export type Interruption = Exclude<RandomEvent, 'potato'>;

export const QUIZ_MS = 5000;
export const RAID = { ms: 3000, taps: 5 } as const;
export const POTATO_MS = 10_000;

const CHANCE = 0.7;
const EARLIEST_MS = 8000;
const LATEST_MS = 40_000;
const FROM_LINK_MS = 2000;

const AURA: Record<Interruption, { won: number; lost: number }> = {
  quiz: { won: 50, lost: -50 },
  raid: { won: 50, lost: -100 },
};

export function eventAura(event: Interruption, won: boolean): number {
  return won ? AURA[event].won : AURA[event].lost;
}

export interface PlannedEvent {
  readonly event: RandomEvent;
  /** Milliseconds of play before it happens. Time spent paused doesn't count. */
  readonly at: number;
}

type Random = () => number;

const pick = <T>(items: readonly T[], random: Random): T | undefined => items[Math.floor(random() * items.length)];

/** Decides what will interrupt one attempt at a Mission, if anything. */
export function planEvent(random: Random): PlannedEvent | undefined {
  if (random() >= CHANCE) return undefined;
  const event = pick(RANDOM_EVENTS, random);
  return event && { event, at: EARLIEST_MS + random() * (LATEST_MS - EARLIEST_MS) };
}

/** For testing: a link ending in ?event=quiz, potato, raid or none decides instead of chance. */
export function planFromLink(link: string, random: Random): PlannedEvent | undefined {
  const wanted = new URLSearchParams(link).get('event');
  if (wanted === 'none') return undefined;
  const event = RANDOM_EVENTS.find((candidate) => candidate === wanted);
  return event ? { event, at: FROM_LINK_MS } : planEvent(random);
}

/** A Mission that reaches stage 3 first gets no Random Event. */
export function isDue({ at }: PlannedEvent, playedMs: number, stage: Stage): boolean {
  return stage !== 3 && playedMs >= at;
}

interface Question {
  readonly question: string;
  readonly right: string;
  readonly wrong: readonly [string, string];
}

export const QUESTIONS: readonly Question[] = [
  { question: 'What is the most important number at NSUT?', right: '75%', wrong: ['10 CGPA', '42'] },
  { question: 'When is Maggi officially cooked?', right: '2 AM', wrong: ['At noon', 'Before dinner'] },
  { question: 'When does an assignment begin?', right: 'After the deadline', wrong: ['On day one', 'Last semester'] },
  { question: 'What does "Present, sir!" mean?', right: 'I am in the canteen', wrong: ['I am a gift', 'I am listening'] },
  { question: 'How many people share one charger?', right: 'The whole wing', wrong: ['One', 'Two'] },
  { question: 'What is a group project?', right: 'One person working', wrong: ['Teamwork', 'A concert'] },
  { question: '"This won\'t come in the exam" means...', right: 'It is Question 1', wrong: ['Relax', 'Go home'] },
  { question: 'Where is the best WiFi on campus?', right: 'Where you are not', wrong: ['The library', 'Everywhere'] },
  { question: 'How long is "five minutes" in the canteen line?', right: 'One full lecture', wrong: ['Five minutes', 'Two minutes'] },
  { question: 'What powers an engineering student?', right: 'Chai', wrong: ['Sleep', 'Sunlight'] },
  { question: 'What is an 8 AM class?', right: 'A rumour', wrong: ['A good idea', 'Breakfast'] },
  { question: 'Who has the notes?', right: 'A friend of a friend', wrong: ['You', 'Everyone'] },
];

export interface PickedQuestion {
  readonly question: string;
  readonly answers: readonly string[];
  readonly rightIndex: number;
}

/** Picks a question and puts its right answer in a random place. */
export function pickQuestion(random: Random): PickedQuestion {
  const { question, right, wrong } = pick(QUESTIONS, random) as Question;
  const rightIndex = Math.floor(random() * 3);
  const others = random() < 0.5 ? wrong : [...wrong].reverse();
  return { question, answers: [...others.slice(0, rightIndex), right, ...others.slice(rightIndex)], rightIndex };
}
