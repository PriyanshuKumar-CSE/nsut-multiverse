import { expect, it } from 'vitest';
import { advance, duration, inbox, label, resolve, score, whack } from './logic';

it('wins all three stages with perfect play and loses when idle', () => {
  for (const play of [true, false]) {
    const s = inbox();
    let result;
    for (let tick = 0; tick < 1400 && !result; tick++) {
      advance(s, 100);
      if (play) {
        if (s.call) whack(s, 0);
        s.slots.forEach((task, i) => {
          if (task && task.kind !== 'important') whack(s, i);
        });
      }
      result = resolve(s);
    }
    expect(result?.titleId).toBe(play ? 'left' : 'overflow');
  }
});
for (const stage of [1, 2, 3] as const) {
  it('stage ' + stage + ' permits 98 but ends at 99 unread', () => {
    const s = inbox(stage);
    s.unread = 98;
    expect(resolve(s)).toBeUndefined();
    s.unread++;
    expect(resolve(s)?.titleId).toBe('overflow');
  });
  it('stage ' + stage + ' resolves at its deadline and carries unread', () => {
    const s = inbox(stage);
    s.elapsed = duration[stage] - 1;
    s.unread = 47;
    s.spam = stage === 3 ? 29 : 0;
    expect(resolve(s)).toBeUndefined();
    expect(s.stage).toBe(stage);
    s.elapsed++;
    const result = resolve(s);
    if (stage === 3) expect(result?.titleId).toBe('seen');
    else {
      expect(s.stage).toBe(stage + 1);
      expect(s.unread).toBe(47);
      expect(s.elapsed).toBe(0);
    }
  });
}
it('the thirtieth spam wins on the last frame', () => {
  const s = inbox(3);
  advance(s, 1, () => 0);
  s.spam = 29;
  s.elapsed = 45000;
  whack(s, 0);
  expect(resolve(s)?.outcome).toBe('win');
});
it('labels important messages and penalises them once', () => {
  const s = inbox(3);
  advance(s, 2160, () => 0);
  expect(label(s.slots[3]!)).toBe('IMPORTANT');
  whack(s, 3);
  whack(s, 3);
  expect(s.unread).toBe(34);
  expect(s.spam).toBe(0);
});
it('blocks input during calls and big tasks take three hits', () => {
  const s = inbox(2);
  advance(s, 6300, () => 0);
  expect(s.call).toBe(true);
  whack(s, 3);
  expect(s.call).toBe(false);
  whack(s, 3);
  whack(s, 3);
  expect(s.unread).toBe(28);
  whack(s, 3);
  expect(s.unread).toBe(27);
  s.unread = 0;
  whack(s, 0);
  expect(s.unread).toBe(0);
});
it('bounds score and deducts ten per unread', () => {
  expect([-1, 0, 20, 99, 110].map(score)).toEqual([1000, 1000, 800, 10, 0]);
});
