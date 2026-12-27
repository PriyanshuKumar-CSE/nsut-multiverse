import { describe, expect, it } from 'vitest';
import { QUESTIONS, eventAura, isDue, pickQuestion, planEvent, planFromLink, type PlannedEvent } from './random-events';

/** Gives these numbers in turn, then keeps giving the last one. */
const rolls = (...numbers: number[]) => () => (numbers.length > 1 ? numbers.shift() : numbers[0]) ?? 0;

/** Many plans, spread evenly over everything that could be rolled. */
function manyPlans(): (PlannedEvent | undefined)[] {
  const steps = Array.from({ length: 20 }, (_, step) => step / 20);
  return steps.flatMap((a) => steps.flatMap((b) => steps.map((c) => planEvent(rolls(a, b, c)))));
}

describe('planning a Random Event', () => {
  it('sometimes plans none, and otherwise any of the three', () => {
    const kinds = new Set(manyPlans().map((plan) => plan?.event));
    expect(kinds).toEqual(new Set([undefined, 'quiz', 'potato', 'raid']));
  });

  it('gives the player a few seconds to settle in first', () => {
    for (const plan of manyPlans()) if (plan) expect(plan.at).toBeGreaterThanOrEqual(8000);
  });

  it('happens on time in stages 1 and 2, but never in stage 3', () => {
    const plan: PlannedEvent = { event: 'quiz', at: 10_000 };
    expect(isDue(plan, 9999, 1)).toBe(false);
    expect(isDue(plan, 10_000, 1)).toBe(true);
    expect(isDue(plan, 10_000, 2)).toBe(true);
    expect(isDue(plan, 10_000, 3)).toBe(false);
  });

  it.each(['quiz', 'potato', 'raid'] as const)('can be chosen in the link: %s', (event) => {
    expect(planFromLink(`?mission=canteen&event=${event}`, rolls(0.99))?.event).toBe(event);
  });

  it('can be switched off in the link', () => {
    expect(planFromLink('?event=none', rolls(0))).toBeUndefined();
  });

  it('is left to chance by any other link', () => {
    for (const link of ['', '?mission=canteen', '?event=exam']) {
      expect(planFromLink(link, rolls(0))).toEqual(planEvent(rolls(0)));
    }
  });
});

describe('Aura from Random Events', () => {
  it('matches the team plan', () => {
    expect(eventAura('quiz', true)).toBe(50);
    expect(eventAura('quiz', false)).toBe(-50);
    expect(eventAura('raid', true)).toBe(50);
    expect(eventAura('raid', false)).toBe(-100);
  });
});

describe('Surprise Quiz questions', () => {
  it('have three different answers, short enough to read in five seconds', () => {
    for (const { question, right, wrong } of QUESTIONS) {
      expect(new Set([right, ...wrong]).size).toBe(3);
      expect(question.length).toBeLessThanOrEqual(56);
      for (const answer of [right, ...wrong]) expect(answer.length).toBeLessThanOrEqual(26);
    }
  });

  it('can each be picked, with the right answer in any place', () => {
    const steps = Array.from({ length: 60 }, (_, step) => step / 60);
    const picked = steps.flatMap((a) => steps.map((b) => pickQuestion(rolls(a, b, a))));
    expect(new Set(picked.map(({ question }) => question)).size).toBe(QUESTIONS.length);
    expect(new Set(picked.map(({ rightIndex }) => rightIndex))).toEqual(new Set([0, 1, 2]));
    for (const { question, answers, rightIndex } of picked) {
      const original = QUESTIONS.find((candidate) => candidate.question === question);
      expect(answers[rightIndex]).toBe(original?.right);
      expect([...answers].sort()).toEqual([original?.right, ...(original?.wrong ?? [])].sort());
    }
  });
});
