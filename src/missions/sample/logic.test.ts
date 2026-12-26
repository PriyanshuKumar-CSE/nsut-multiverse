import { describe, expect, it } from 'vitest';
import { newLecture, pinch, score, tick, type Lecture } from './logic';

/** Plays until the end, pinching every `gap` milliseconds. */
function play(gap: number, lecture: Lecture = newLecture(1, false)): Lecture {
  let time = 0;
  while (lecture.status === 'playing' && time < 60_000) {
    lecture = tick(lecture, 50);
    time += 50;
    if (time % gap === 0) lecture = pinch(lecture);
  }
  return lecture;
}

describe('Stay Awake', () => {
  it('is won by a perfect run', () => {
    const end = play(200);
    expect(end.status).toBe('won');
    expect(end.stagesPassed).toBe(3);
  });

  it('is lost by doing nothing, in stage 1', () => {
    const end = play(Number.POSITIVE_INFINITY);
    expect(end.status).toBe('lost');
    expect(end.stage).toBe(1);
  });

  it.each([
    [1, 4000],
    [2, 2857],
    [3, 2222],
  ] as const)('stage %s puts an idle player to sleep after about %s ms', (stage, ms) => {
    const start = newLecture(stage, false);
    expect(tick(start, ms - 1).status).toBe('playing');
    expect(tick(start, ms + 1).status).toBe('lost');
  });

  it.each([1, 2] as const)('stage %s leads to the next one, fully awake', (stage) => {
    const nearlyDone = { ...newLecture(stage, false), timeLeft: 10 };
    const next = tick(nearlyDone, 10);
    expect(next.stage).toBe(stage + 1);
    expect(next.energy).toBe(100);
    expect(next.timeLeft).toBe(8000);
  });

  it('counts falling asleep exactly as the bell rings as a win', () => {
    // Stage 3 drains 45 energy a second, so 45 energy lasts exactly 1000 ms.
    const start = { ...newLecture(3, false), energy: 45, timeLeft: 1000 };
    expect(tick(start, 1000).status).toBe('won');
  });

  it('never goes above full energy', () => {
    expect(pinch(newLecture(1, false)).energy).toBe(100);
  });

  it('ignores everything after the end', () => {
    const end = play(Number.POSITIVE_INFINITY);
    expect(pinch(tick(end, 1000))).toEqual(end);
  });

  it('plays only one stage in Demo Mode', () => {
    const end = play(200, newLecture(2, true));
    expect(end.status).toBe('won');
    expect(end.stagesPassed).toBe(1);
  });

  it('keeps the score between 0 and 1000', () => {
    for (const gap of [50, 100, 200, 300, 400, Number.POSITIVE_INFINITY]) {
      expect(score(play(gap))).toBeGreaterThanOrEqual(0);
      expect(score(play(gap))).toBeLessThanOrEqual(1000);
    }
    expect(score(play(50))).toBeGreaterThan(score(play(300)));
  });
});
