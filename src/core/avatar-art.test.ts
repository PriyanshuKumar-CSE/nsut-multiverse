import { describe, expect, it } from 'vitest';
import { walkingStep } from './avatar-art';

describe('walking legs', () => {
  it('stand together when the player stops', () => {
    for (const time of [0, 130, 260, 999]) expect(walkingStep(time, false)).toBe('standing');
  });

  it('take turns, several times a second', () => {
    const steps = Array.from({ length: 60 }, (_, frame) => walkingStep((frame * 1000) / 60, true));
    const changes = steps.filter((step, frame) => frame > 0 && step !== steps[frame - 1]).length;
    expect(new Set(steps)).toEqual(new Set(['left', 'right']));
    expect(changes).toBeGreaterThanOrEqual(5);
    expect(changes).toBeLessThanOrEqual(10);
  });
});
