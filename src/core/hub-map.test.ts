import { describe, expect, it } from 'vitest';
import { DIMENSIONS, playableMission } from './dimensions';
import {
  FINAL_PORTAL,
  HUB,
  PLAYER_FEET,
  START,
  besidePortal,
  isAtFinalPortal,
  portalAt,
  walls,
} from './hub-map';
import type { MissionInfo } from './mission';

type Point = { x: number; y: number };

function canStand({ x, y }: Point): boolean {
  const halfWidth = PLAYER_FEET.width / 2;
  const halfHeight = PLAYER_FEET.height / 2;
  if (x < halfWidth || x > HUB.width - halfWidth) return false;
  if (y < halfHeight || y > HUB.height - halfHeight) return false;
  return walls().every(
    (wall) =>
      Math.abs(x - wall.x) >= halfWidth + wall.width / 2 ||
      Math.abs(y - wall.y) >= halfHeight + wall.height / 2,
  );
}

/** Walks everywhere it can from the start, without passing through Portals. */
function portalsReached(): Set<string> {
  const reached = new Set<string>();
  const seen = new Set<string>();
  const queue: Point[] = [START];
  for (let spot = queue.pop(); spot; spot = queue.pop()) {
    const key = `${spot.x},${spot.y}`;
    if (seen.has(key) || !canStand(spot)) continue;
    seen.add(key);
    const portal = portalAt(spot);
    if (portal) {
      reached.add(portal.id);
      continue;
    }
    for (const [dx, dy] of [[10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
      queue.push({ x: spot.x + dx, y: spot.y + dy });
    }
  }
  return reached;
}

describe('the Hub map', () => {
  it('has the nine Dimensions from the team plan', () => {
    expect(DIMENSIONS.map((dimension) => dimension.id).sort()).toEqual(
      ['apj', 'blocks', 'canteen', 'dod', 'end-sems', 'ground', 'hostel', 'society', 'tnp'],
    );
  });

  it('lets the player walk to every Portal', () => {
    expect([...portalsReached()].sort()).toEqual(DIMENSIONS.map(({ id }) => id).sort());
  });

  it('starts the player in the open, not in a Portal', () => {
    expect(canStand(START)).toBe(true);
    expect(portalAt(START)).toBeUndefined();
  });

  it.each(DIMENSIONS.map(({ id }) => id))('puts the player beside the %s Portal, not back in it', (id) => {
    const spot = besidePortal(id);
    expect(canStand(spot)).toBe(true);
    expect(portalAt(spot)).toBeUndefined();
    expect(portalAt({ x: spot.x, y: spot.y - 50 })?.id).toBe(id);
  });

  it('uses the start when a Mission has no Portal, like the sample', () => {
    expect(besidePortal('sample')).toEqual(START);
    expect(besidePortal(undefined)).toEqual(START);
  });
});

describe('the Final Portal', () => {
  it('can be walked into straight up from the start', () => {
    for (let y = START.y; y >= FINAL_PORTAL.y; y -= 5) {
      expect(canStand({ x: START.x, y })).toBe(true);
      expect(portalAt({ x: START.x, y })).toBeUndefined();
    }
    expect(isAtFinalPortal({ x: START.x, y: FINAL_PORTAL.y })).toBe(true);
  });

  it('is not where the player starts', () => {
    expect(isAtFinalPortal(START)).toBe(false);
  });
});

describe('what is behind a Portal', () => {
  const canteen = { id: 'canteen', status: 'playable' } as MissionInfo;

  it('is the Mission, when it is playable', () => {
    expect(playableMission('canteen', [canteen])).toBe(canteen);
  });

  it('is nothing yet, when there is no Mission or only a teaser', () => {
    expect(playableMission('hostel', [canteen])).toBeUndefined();
    expect(playableMission('canteen', [{ ...canteen, status: 'teaser' }])).toBeUndefined();
  });
});
