import { describe, expect, it } from 'vitest';
import { SCREEN } from '../../core/screen';
import { Camera } from './camera';

describe('the camera', () => {
  const camera = new Camera({ x: 0, y: 3, z: 10 }, { x: 0, y: 1, z: 0 }, 50);

  it('puts what it looks at in the middle', () => {
    const { x, y } = camera.see({ x: 0, y: 1, z: 0 });
    expect(x).toBeCloseTo(SCREEN.width / 2);
    expect(y).toBeCloseTo(SCREEN.height / 2);
  });

  it('draws far things smaller, and right things on the right', () => {
    const [near, far] = [camera.see({ x: 2, y: 0, z: 4 }), camera.see({ x: 2, y: 0, z: -20 })];
    expect(near.size).toBeGreaterThan(far.size);
    expect(near.x).toBeGreaterThan(far.x);
    expect(far.x).toBeGreaterThan(SCREEN.width / 2);
  });

  it('has the ground end at the horizon', () => {
    expect(camera.see({ x: 0, y: 0, z: -1e6 }).y).toBeCloseTo(camera.horizon, 1);
    expect(camera.see({ x: 0, y: 0, z: -20 }).y).toBeGreaterThan(camera.horizon);
  });

  it('knows which way it looks', () => {
    expect(camera.heading).toBeCloseTo(0);
    expect(new Camera({ x: 0, y: 1, z: 0 }, { x: 5, y: 0, z: 0 }, 50).heading).toBeCloseTo(Math.PI / 2);
  });
});
