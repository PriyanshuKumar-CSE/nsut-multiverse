import { describe, expect, it } from 'vitest';
import { DIMENSIONS, playableMission } from './dimensions';
import {
  FINAL_PORTAL,
  FINAL_PORTAL_SIGN,
  HUB,
  PATHS,
  PLAYER_FEET,
  PORTALS,
  START,
  VIEW,
  besidePortal,
  isAtFinalPortal,
  isClearOfTopBar,
  isFinalPortalHiding,
  isHiding,
  portalAt,
  walls,
} from './hub-map';
import { AVATAR, AVATAR_ORIGIN } from './avatar-art';
import type { MissionInfo } from './mission';
import { HUB_BAR, SCREEN } from './screen';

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

  it('hides a player who walks behind its arch, but not one in front or beside it', () => {
    expect(isFinalPortalHiding({ x: 640, y: 320 })).toBe(true);
    expect(isFinalPortalHiding({ x: 640, y: 365 })).toBe(false);
    expect(isFinalPortalHiding({ x: 560, y: 320 })).toBe(false);
    expect(isFinalPortalHiding(START)).toBe(false);
  });
});

describe('tall buildings', () => {
  const hiding = (spot: Point) => PORTALS.filter((portal) => isHiding(portal, spot)).map(({ id }) => id);

  it('hide a player who walks behind them', () => {
    expect(hiding({ x: 640, y: 500 })).toEqual(['canteen']);
  });

  it('do not hide a player in front of them or at the start', () => {
    expect(hiding({ x: 640, y: 662 })).toEqual([]);
    expect(hiding(START)).toEqual([]);
  });

  it('do not hide a player who is beside them', () => {
    expect(hiding({ x: 760, y: 560 })).toEqual([]);
  });

  it('hide a little more on the left, where they lean', () => {
    expect(hiding({ x: 532, y: 500 })).toEqual(['canteen']);
    expect(hiding({ x: 526, y: 500 })).toEqual([]);
  });

  it('fit inside what the camera can see', () => {
    for (const { building, tall } of PORTALS) {
      expect(building.y - building.height / 2 - tall).toBeGreaterThanOrEqual(VIEW.y);
    }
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

  it('keeps the words of the Final Portal clear of the labels at the top of the screen', () => {
    // On the paths beside the Final Portal, with the camera centred on the player.
    const besidePath = PATHS.filter(({ y, width, height }) => width > height && y > FINAL_PORTAL.y && y < 500);
    expect(besidePath).toHaveLength(1);
    for (const { y } of besidePath) {
      const topOfScreen = y - SCREEN.height / 2;
      const { name } = FINAL_PORTAL_SIGN;
      expect(name.y - name.height / 2 - topOfScreen).toBeGreaterThan(HUB_BAR.bottom);
    }
  });

  it('never shows words of the Final Portal under those labels, wherever the player stands', () => {
    for (let playerY = 0; playerY <= HUB.height; playerY++) {
      const topOfScreen = playerY - SCREEN.height / 2;
      for (const { y, height } of Object.values(FINAL_PORTAL_SIGN)) {
        const topOfWords = y - height / 2 - topOfScreen;
        const isCovered = topOfWords < HUB_BAR.bottom && topOfWords + height > HUB_BAR.top;
        expect(isCovered && isClearOfTopBar({ y, height }, topOfScreen)).toBe(false);
      }
    }
    expect(isClearOfTopBar(FINAL_PORTAL_SIGN.name, START.y - SCREEN.height / 2)).toBe(true);
  });

  it('starts the player clear of the words of the Final Portal', () => {
    const topOfPlayer = START.y - AVATAR.height * AVATAR_ORIGIN.y;
    const { status } = FINAL_PORTAL_SIGN;
    expect(topOfPlayer).toBeGreaterThanOrEqual(status.y + status.height / 2);
  });
});
