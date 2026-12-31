// Turns the plan's lines into walls with doorways. No Phaser here. Distances are in the plan's units.

import { CORRIDORS, COURTYARDS, GLASS_DOORS, LOOSE_WALLS, ROOMS, contains, distance, isOpen, type Point, type Room, type Shape } from './map';

export const WALL = { thick: 5, tall: 15 } as const;
const DOORWAY = 11;
const WIDE_DOORWAY = 15;

export interface Wall {
  readonly from: Point;
  readonly to: Point;
  readonly kind: 'wall' | 'glass';
  /** Whether it faces the garden, so it has windows. */
  readonly isOutside: boolean;
  /** Whether someone could stand right behind it, so it must be drawn over them. */
  readonly hidesPeople: boolean;
}

/** Offices and lifts have doors that stay shut, so there is no gap in the wall. */
export const isOpenDoorway = ({ kind, door }: Room): boolean => door !== undefined && kind !== 'office' && kind !== 'lift';

interface Gap extends Point {
  readonly half: number;
}
const GAPS: readonly Gap[] = ROOMS.filter(isOpenDoorway).map(({ door, kind }) => ({
  x: door!.x,
  y: door!.y,
  half: kind === 'stairs' ? WIDE_DOORWAY : DOORWAY,
}));

type Line = readonly [from: Point, to: Point];

const linesOf = (corners: Shape, isClosed: boolean): Line[] =>
  corners.flatMap((from, index): Line[] => {
    const to = corners[index + 1] ?? (isClosed ? corners[0] : undefined);
    return to ? [[from, to]] : [];
  });

/** How far along a line a spot is, and how far away from it. */
function measure([from, to]: Line, { x, y }: Point): { along: number; away: number } {
  const length = distance(from, to);
  const [right, down] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const [offX, offY] = [x - from.x, y - from.y];
  return { along: offX * right + offY * down, away: Math.abs(offX * down - offY * right) };
}

function cutDoorways(whole: Line): Line[] {
  const [from, to] = whole;
  const length = distance(from, to);
  const at = (along: number): Point => ({ x: from.x + ((to.x - from.x) * along) / length, y: from.y + ((to.y - from.y) * along) / length });
  let pieces: [number, number][] = [[0, length]];
  for (const gap of GAPS) {
    const { along, away } = measure(whole, gap);
    if (away > 5) continue;
    pieces = pieces.flatMap(([start, end]): [number, number][] => [
      [start, Math.min(end, along - gap.half)],
      [Math.max(start, along + gap.half), end],
    ]);
    pieces = pieces.filter(([start, end]) => end - start > 1);
  }
  return pieces.map(([start, end]) => [at(start), at(end)]);
}

/** Neighbouring rooms share a wall, which only needs drawing once. */
function withoutCopies(lines: readonly Line[]): Line[] {
  const kept: Line[] = [];
  for (const line of [...lines].sort((a, b) => distance(...b) - distance(...a))) {
    const isCopy = kept.some((other) => {
      const length = distance(...other);
      return line.every((end) => {
        const { along, away } = measure(other, end);
        return away < 3 && along > -3 && along < length + 3;
      });
    });
    if (!isCopy) kept.push(line);
  }
  return kept;
}

const INDOORS: readonly Shape[] = [...ROOMS.map(({ shape }) => shape), ...CORRIDORS, ...COURTYARDS];
export const isIndoors = (x: number, y: number): boolean => INDOORS.some((shape) => contains(shape, x, y));

function toWall([from, to]: Line, kind: Wall['kind']): Wall {
  const spots = [0.15, 0.5, 0.85].map((part) => ({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }));
  return {
    from,
    to,
    kind,
    isOutside: spots.every(({ x, y }) => !isIndoors(x, y + 12)),
    hidesPeople: spots.some(({ x, y }) => isOpen(0, x, y - 9) || isOpen(0, x, y - 14)),
  };
}

export const WALLS: readonly Wall[] = [
  ...withoutCopies([
    ...ROOMS.filter(({ kind }) => kind !== 'lift').flatMap(({ shape }) => linesOf(shape, true)),
    ...LOOSE_WALLS.flatMap((shape) => linesOf(shape, false)),
  ])
    .flatMap(cutDoorways)
    .map((line) => toWall(line, 'wall')),
  ...ROOMS.filter(({ kind }) => kind === 'lift').flatMap(({ shape }) => linesOf(shape, true)).map((line) => toWall(line, 'wall')),
  ...GLASS_DOORS.flatMap((shape) => linesOf(shape, false)).map((line) => toWall(line, 'glass')),
];

export interface Edge {
  readonly from: Point;
  readonly to: Point;
  /** From 0, facing away from the light, to 1. */
  readonly light: number;
}

/** A wall seen from above: its corners, and the edges whose sides can be seen. */
export function solidOf({ from, to }: Pick<Wall, 'from' | 'to'>, thick: number = WALL.thick): { top: Shape; sides: Edge[] } {
  const length = distance(from, to) || 1;
  const [x, y] = [((to.x - from.x) / length) * (thick / 2), ((to.y - from.y) / length) * (thick / 2)];
  const top: Shape = [
    { x: from.x - x + y, y: from.y - y - x },
    { x: to.x + x + y, y: to.y + y - x },
    { x: to.x + x - y, y: to.y + y + x },
    { x: from.x - x - y, y: from.y - y + x },
  ];
  return { top, sides: visibleSides(top) };
}

/** The edges of a solid shape that face the viewer. Its corners must go clockwise on screen. */
export function visibleSides(corners: Shape): Edge[] {
  return linesOf(corners, true)
    .map(([from, to]) => ({ from, to, across: (to.x - from.x) / (distance(from, to) || 1), down: (to.y - from.y) / (distance(from, to) || 1) }))
    .filter(({ across }) => across < -0.05) // going left means facing down the screen
    .map(({ from, to, down }) => ({ from: to, to: from, light: 0.5 - down * 0.5 }));
}
