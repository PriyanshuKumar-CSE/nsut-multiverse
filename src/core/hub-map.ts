import { HUB_BAR } from './screen';
import { DIMENSIONS, type Dimension } from './dimensions';

// Where everything is in the Hub. No Phaser here, so the map can be tested by itself.

interface Point {
  readonly x: number;
  readonly y: number;
}
/** x and y are the centre. */
export interface Box extends Point {
  readonly width: number;
  readonly height: number;
}

interface Edges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
export function edges({ x, y, width, height }: Box): Edges {
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
}

export const HUB = { width: 1280, height: 760 } as const;
export const START: Point = { x: 640, y: 440 };
/** What the camera can see: the map, and some of the space it floats in. */
export const VIEW = { x: -70, y: -150, width: HUB.width + 140, height: HUB.height + 270 } as const;
/** The part of the player that bumps into walls. */
export const PLAYER_FEET = { width: 24, height: 20 } as const;
const PLAYER_CHEST = 12; // above the feet

const BUILDING = { width: 190, height: 100 } as const;
const PORTAL_BELOW_BUILDING = 82;
const PORTAL_REACH = 30;
const EXIT_BELOW_PORTAL = 60;

/** In the middle of campus, just above where the player starts. */
export const FINAL_PORTAL = { x: START.x, y: 345, reach: 48 } as const;
/** Where its words go: low enough to stay clear of the labels at the top of the screen, and clear of the player at the start. */
export const FINAL_PORTAL_SIGN = { name: { y: 253, height: 26 }, status: { y: 369, height: 20 } } as const;

/** Words hide before they slide under the labels at the top of the screen, which would make both hard to read. */
export const isClearOfTopBar = ({ y, height }: { y: number; height: number }, topOfScreen: number): boolean =>
  y - height / 2 - topOfScreen >= HUB_BAR.bottom;

/** `tall` is how high the building stands. It changes the picture, not the walls. */
const BUILDING_AT: Readonly<Record<string, Point & { readonly tall: number }>> = {
  hostel: { x: 160, y: 110, tall: 104 },
  blocks: { x: 480, y: 110, tall: 122 },
  'end-sems': { x: 800, y: 110, tall: 92 },
  ground: { x: 1120, y: 110, tall: 82 },
  apj: { x: 160, y: 350, tall: 84 },
  tnp: { x: 1120, y: 350, tall: 96 },
  society: { x: 170, y: 580, tall: 82 },
  canteen: { x: 640, y: 580, tall: 80 },
  dod: { x: 1110, y: 580, tall: 86 },
};
/** Buildings lean left by this much of their height, which shows their right side. */
export const LEAN = 0.2;

export const PATHS: readonly Box[] = [
  { x: 640, y: 205, width: 1160, height: 52 },
  { x: 640, y: 445, width: 1160, height: 52 },
  { x: 640, y: 680, width: 1160, height: 52 },
  { x: 320, y: 442, width: 52, height: 526 },
  { x: 960, y: 442, width: 52, height: 526 },
];

export const TREES: readonly Point[] = [
  { x: 420, y: 320 },
  { x: 520, y: 300 },
  { x: 760, y: 300 },
  { x: 860, y: 320 },
  { x: 420, y: 560 },
  { x: 450, y: 625 },
  { x: 860, y: 560 },
  { x: 830, y: 625 },
  { x: 640, y: 270 },
];
const TRUNK = { width: 22, height: 16 } as const;

export interface HubPortal extends Dimension, Point {
  readonly building: Box;
  /** How high the building stands, in pixels. */
  readonly tall: number;
}

export const PORTALS: readonly HubPortal[] = DIMENSIONS.map((dimension) => {
  const at = BUILDING_AT[dimension.id];
  if (!at) throw new Error(`The Hub has no building for "${dimension.id}"`);
  const { x, y, tall } = at;
  return { ...dimension, x, y: y + PORTAL_BELOW_BUILDING, building: { x, y, ...BUILDING }, tall };
});

/** Everything the player bumps into. */
export function walls(): Box[] {
  return [
    ...PORTALS.map((portal) => portal.building),
    ...TREES.map((tree) => ({ ...tree, ...TRUNK })),
  ];
}

/** The Portal the player is standing in, if any. */
export function portalAt({ x, y }: Point): HubPortal | undefined {
  return PORTALS.find((portal) => Math.hypot(portal.x - x, portal.y - y) < PORTAL_REACH);
}

export function isAtFinalPortal({ x, y }: Point): boolean {
  return Math.hypot(FINAL_PORTAL.x - x, FINAL_PORTAL.y - y) < FINAL_PORTAL.reach;
}

/** Whether this Portal's building stands between the player and the camera. */
export function isHiding({ building, tall }: HubPortal, player: Point): boolean {
  const { left, right, top, bottom } = edges(building);
  return isBehind({ left: left - tall * LEAN, right, top: top - tall, bottom }, player);
}

/** The same, for the arch of the Final Portal. */
export function isFinalPortalHiding(player: Point): boolean {
  const { x, y } = FINAL_PORTAL;
  return isBehind({ left: x - 50, right: x + 70, top: y - 102, bottom: y + 2 }, player);
}

function isBehind({ left, right, top, bottom }: Edges, { x, y }: Point): boolean {
  return x > left && x < right && y - PLAYER_CHEST > top && y < bottom;
}

/** Where the player appears after leaving a Dimension. */
export function besidePortal(dimensionId: string | undefined): Point {
  const portal = PORTALS.find(({ id }) => id === dimensionId);
  return portal ? { x: portal.x, y: portal.y + EXIT_BELOW_PORTAL } : START;
}
