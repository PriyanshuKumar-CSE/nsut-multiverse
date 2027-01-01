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
 *
 * Depth = x + y (painter's order): anything with a larger x+y is closer to
 * the camera and must be drawn on top.
 */

export const ISO_X = 0.60;
export const ISO_Y = 0.30;

/** Screen offset so the room sits centered in the 960x540 canvas. */
export const ISO_ORIGIN_X = 480;
export const ISO_ORIGIN_Y = 104;

export function isoX(x: number, y: number): number {
  return ISO_ORIGIN_X + (x - y) * ISO_X;
}

export function isoY(x: number, y: number): number {
  return ISO_ORIGIN_Y + (x + y) * ISO_Y;
}

export function depthOf(x: number, y: number): number {
  return x + y;
}

/**
 * Builds the polygon points of a room-space rectangle projected to iso space.
 * Returns flat [x0, y0, x1, y1, ...] pairs ready for Phaser's graphics API.
 */
export function isoRectPoints(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): number[] {
  return [
    isoX(rx, ry),
    isoY(rx, ry),
    isoX(rx + rw, ry),
    isoY(rx + rw, ry),
    isoX(rx + rw, ry + rh),
    isoY(rx + rw, ry + rh),
    isoX(rx, ry + rh),
    isoY(rx, ry + rh),
  ];
}

/**
 * Builds an extruded 3D box (top face + two visible side faces) for furniture.
 * `h` is the visual height in screen pixels. Returns the three faces so the
 * caller can draw them with different shades (top brightest, front mid, side dark).
 */
export function isoBoxFaces(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  h: number,
): {
  top: number[];
  left: number[]; // face toward lower x+y (front-left)
  right: number[]; // face toward higher x-y (front-right)
} {
  const x0 = rx;
  const y0 = ry;
  const x1 = rx + rw;
  const y1 = ry + rh;

  // Top face corners (raised by h)
  const tA = [isoX(x0, y0), isoY(x0, y0) - h] as const;
  const tB = [isoX(x1, y0), isoY(x1, y0) - h] as const;
  const tC = [isoX(x1, y1), isoY(x1, y1) - h] as const;
  const tD = [isoX(x0, y1), isoY(x0, y1) - h] as const;

  // Front-left face: edge (x0,y1)-(x1,y1) dropped down
  const left = [
    tD[0], tD[1],
    tC[0], tC[1],
    isoX(x1, y1), isoY(x1, y1),
    isoX(x0, y1), isoY(x0, y1),
  ];

  // Front-right face: edge (x1,y0)-(x1,y1) dropped down
  const right = [
    tB[0], tB[1],
    tC[0], tC[1],
    isoX(x1, y1), isoY(x1, y1),
    isoX(x1, y0), isoY(x1, y0),
  ];

  return { top: [...tA, ...tB, ...tC, ...tD], left, right };
}

/** Darken/lighten a 0xRRGGBB color by a factor (0..2). */
export function shadeColor(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}
