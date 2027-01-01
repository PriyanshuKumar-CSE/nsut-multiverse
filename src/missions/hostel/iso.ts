/**
 * Isometric projection helpers for the "Maggi at 2 AM" hostel mission.
 *
 * The mission logic stays in flat 2D room coordinates (ROOM_BOUNDS space).
 * The scene renders everything through a 2:1 isometric projection so the
 * hostel room reads as a proper 3D-style diorama (like the NSUT multiverse
 * games the team liked).
 *
 *   isoX = (x - y) * ISO_X
 *   isoY = (x + y) * ISO_Y
 */

export const ISO_X = 0.60;
export const ISO_Y = 0.30;

/** Screen offset so the room sits in the middle of the 960x540 canvas. */
export const ISO_ORIGIN_X = 385;
export const ISO_ORIGIN_Y = 104;

export function isoX(x: number, y: number): number {
  return ISO_ORIGIN_X + (x - y) * ISO_X;
}

export function isoY(x: number, y: number): number {
  return ISO_ORIGIN_Y + (x + y) * ISO_Y;
}

export interface IsoPoint {
  x: number;
  y: number;
}

/** A spot in the room, `up` pixels above the floor, on the screen. */
export const isoPoint = (x: number, y: number, up = 0): IsoPoint => ({ x: isoX(x, y), y: isoY(x, y) - up });

/** A room-space rectangle on the screen, `up` pixels above the floor, ready for Phaser's fillPoints and strokePoints. */
export function isoRectPoints(rx: number, ry: number, rw: number, rh: number, up = 0): IsoPoint[] {
  return [isoPoint(rx, ry, up), isoPoint(rx + rw, ry, up), isoPoint(rx + rw, ry + rh, up), isoPoint(rx, ry + rh, up)];
}

/** An upright wall between two spots in the room, from `low` to `high` pixels above the floor. */
export function isoWallPoints(from: IsoPoint, to: IsoPoint, high: number, low = 0): IsoPoint[] {
  return [isoPoint(from.x, from.y, high), isoPoint(to.x, to.y, high), isoPoint(to.x, to.y, low), isoPoint(from.x, from.y, low)];
}

/** The three faces you can see of a box, so each can have its own shade. It stands `low` pixels above the floor. */
export function isoBoxFaces(rx: number, ry: number, rw: number, rh: number, high: number, low = 0) {
  const front = { x: rx + rw, y: ry + rh };
  return {
    top: isoRectPoints(rx, ry, rw, rh, high),
    left: isoWallPoints({ x: rx, y: ry + rh }, front, high, low),
    right: isoWallPoints({ x: rx + rw, y: ry }, front, high, low),
  };
}

/** Darken/lighten a 0xRRGGBB color by a factor (0..2). */
export function shadeColor(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}
