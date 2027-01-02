import { describe, it, expect } from 'vitest';
import { create, step, State, LEVELS } from './logic';

const idle = { x: 0, y: 0, hold: false };
const half = () => 0.5;
function bot(s: State) {
  if (s.stage === 1) { if (s.items[0]) s.player = { x: s.items[0].x, y: s.items[0].y }; return idle; }
  if (s.stage === 2) return { ...idle, hold: s.phase !== 'near' };
  return { ...idle, hold: s.phase !== 'quiet', tap: s.mates[0]?.id };
}
function run(s: State, player: (s: State) => typeof idle & { tap?: number }) {
  for (let i = 0; i < 5000 && !s.result; i++) step(s, 0.05, player(s), half);
  return s.result!;
}

describe('hostel', () => {
  it.each([1, 2, 3, 4, 5])('level %i can be won', n => expect(run(create(1, n), bot).outcome).toBe('win'));
  it('doing nothing loses', () => expect(run(create(), () => idle).outcome).toBe('lose'));
  it('stage 1 fails when time ends', () => {
    const s = create(1); s.timeLeft = 0.05; step(s, 0.05, idle);
    expect(s.result?.titleId).toBe('hungry');
  });
  it('stage 2 passes at the exact heat on the last tick', () => {
    const s = create(2); s.heat = LEVELS[0]!.heat - 0.05; s.timeLeft = 0.05;
    step(s, 0.05, { ...idle, hold: true });
    expect(s.stage).toBe(3);
  });
  it('stage 3 win beats timeout on the same tick', () => {
    const s = create(3); s.fed = LEVELS[0]!.mates - 1; s.timeLeft = 0.05;
    s.mates = [{ id: 1, x: 100, y: 200, patience: 1 }];
    step(s, 0.05, { ...idle, tap: 1 });
    expect(s.result?.outcome).toBe('win');
  });
  it('score stays within 0 to 1000', () => {
    const score = run(create(), () => idle).score;
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1000);
  });
});
