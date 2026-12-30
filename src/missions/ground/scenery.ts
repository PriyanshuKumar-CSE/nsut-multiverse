import type Phaser from 'phaser';
import { COLOURS, css } from '../../core/look';
import { ball, box, fade, line, oval, shape, type Spot } from '../../core/ink';
import { makeInkPicture, type Ink } from '../../core/picture';
import { SCREEN } from '../../core/screen';
import type { Camera, Place } from './camera';

// The campus around the ground, and the things people play with.

const { width: WIDTH, height: HEIGHT } = SCREEN;
const CREAM = css(COLOURS.cream);
const YELLOW = css(COLOURS.yellow);

export const GRASS = { light: '#79b36a', dark: '#6aa65f', far: '#8cc07a' } as const;

function paintSky(ink: Ink, width: number, horizon: number): void {
  box(ink, fade(ink, [0, 0], [0, horizon], '#7dbfc2', '#d9ecd8'), 0, 0, width, horizon + 2);
  for (const [x, y, size] of [[0.12, 0.42, 1], [0.44, 0.24, 1.2], [0.71, 0.46, 0.9], [0.9, 0.3, 1]] as const) {
    for (const [dx, dy, across] of [[-26, 5, 24], [0, 0, 34], [28, 6, 22]] as const) {
      oval(ink, 'rgba(255,250,236,.6)', x * width + dx * size, y * horizon + dy * size, across * size, across * 0.36 * size);
    }
  }
}

function paintBuilding(ink: Ink, x: number, ground: number, width: number, height: number, name?: string): void {
  box(ink, fade(ink, [x, 0], [x + width, 0], '#f6e6c2', '#e2c997'), x, ground - height, width, height);
  box(ink, '#b0683d', x - 4, ground - height - 6, width + 8, 8, 2);
  const columns = Math.floor(width / 17);
  for (let column = 0; column < columns; column++) {
    for (let y = ground - height + 9; y < ground - 9; y += 14) {
      box(ink, '#4f8d97', x + 6 + (column * (width - 12)) / columns, y, 9, 8, 1.5);
    }
  }
  if (!name) return;
  ink.font = '900 13px Arial';
  ink.textAlign = 'center';
  const wide = ink.measureText(name).width + 16;
  box(ink, css(COLOURS.sign), x + width / 2 - wide / 2, ground - height - 24, wide, 19, 4);
  ink.fillStyle = CREAM;
  ink.fillText(name, x + width / 2, ground - height - 10);
}

function paintTreeLine(ink: Ink, width: number, ground: number, size: number): void {
  for (let index = 0, x = 0; x < width; index++, x += size * 1.1) {
    const bump = size * (0.78 + 0.3 * Math.abs(Math.sin(index * 2.4)));
    // Again past each edge, so the picture can repeat.
    for (const at of [x, x - width, x + width]) ball(ink, at, ground - bump * 0.35, bump, '#8cc06c', '#336f4a');
  }
}

const HORIZON_PICTURE = { name: 'ground-horizon', width: 1665, height: 260 } as const;

/** Sky, campus and trees all the way around, for the track. It repeats from left to right. */
export function horizonPicture(scene: Phaser.Scene): typeof HORIZON_PICTURE {
  const { name, width, height } = HORIZON_PICTURE;
  makeInkPicture(scene, name, width, height, (ink) => {
    paintSky(ink, width, height);
    paintBuilding(ink, 160, height, 250, 74, 'NSUT');
    paintBuilding(ink, 640, height, 150, 92, 'HOSTEL');
    paintBuilding(ink, 1020, height, 200, 66, 'CANTEEN');
    paintBuilding(ink, 1380, height, 130, 84);
    paintTreeLine(ink, width, height, 22);
  });
  return HORIZON_PICTURE;
}

/** Paints a flat shape on the ground. */
export type OnGround = (colour: string, ...corners: (readonly [x: number, z: number])[]) => void;

/** The whole view behind a sport that stays in one place. */
export function paintField(ink: Ink, camera: Camera, nearest: number, paintLines: (onGround: OnGround) => void): void {
  const { horizon } = camera;
  paintSky(ink, WIDTH, horizon);
  paintBuilding(ink, 70, horizon, 190, 52);
  paintBuilding(ink, 690, horizon, 200, 64, 'NSUT');
  paintBuilding(ink, 300, horizon, 90, 36);
  paintTreeLine(ink, WIDTH, horizon, 15);
  box(ink, fade(ink, [0, horizon], [0, HEIGHT], GRASS.far, GRASS.dark), 0, horizon, WIDTH, HEIGHT - horizon);

  const onGround: OnGround = (colour, ...corners) =>
    shape(ink, colour, ...corners.map(([x, z]): Spot => {
      const { x: across, y } = camera.see({ x, y: 0, z });
      return [across, y];
    }));
  for (let z = -72, isLight = true; z < nearest; z += 4, isLight = !isLight) {
    const near = Math.min(z + 4, nearest);
    if (isLight) onGround('rgba(150,205,125,.38)', [-90, z], [90, z], [90, near], [-90, near]);
  }
  // The crowd, behind a rope.
  const shirts = ['#d6452f', '#2f6f9f', YELLOW, '#7d3f5e', '#2f7f86', CREAM];
  for (let index = 0; index < 74; index++) {
    const { x, y, size } = camera.see({ x: -52 + index * 1.42 + Math.sin(index * 5) * 0.4, y: 0, z: -42 + Math.sin(index * 3) });
    box(ink, shirts[(index * 5) % shirts.length]!, x - 0.3 * size, y - 1.25 * size, 0.6 * size, 1.2 * size, 2);
    oval(ink, ['#c98a5e', '#e0a878', '#b87a50'][index % 3]!, x, y - 1.5 * size, 0.27 * size);
  }
  onGround(CREAM, [-90, -38], [90, -38], [90, -37.4], [-90, -37.4]);
  paintLines(onGround);
}

/** The strip in the middle, with its creases. */
export function paintPitch(onGround: OnGround): void {
  onGround('#c79a62', [-1.75, -12], [1.75, -12], [1.75, 11.6], [-1.75, 11.6]);
  onGround('#dcb983', [-1.6, -12], [1.6, -12], [1.6, 11.6], [-1.6, 11.6]);
  onGround('rgba(140,95,50,.1)', [-0.5, -8], [0.6, -8], [0.7, 7], [-0.6, 7]);
  for (const z of [-8.8, 8.7]) onGround(CREAM, [-1.6, z], [1.6, z], [1.6, z + 0.1], [-1.6, z + 0.1]);
}

/** The penalty area, seen from behind the goal. */
export function paintPenaltyArea(onGround: OnGround): void {
  const wall = (x1: number, z1: number, x2: number, z2: number) => onGround(CREAM, [x1, z1], [x2, z1], [x2, z2], [x1, z2]);
  wall(-60, 9.92, 60, 10.05);
  for (const [half, z] of [[5.5, 4.5], [13, -6.5]] as const) {
    wall(-half, z, half, z + 0.14);
    for (const side of [-1, 1]) wall(side * half - 0.06, z, side * half + 0.06, 10);
  }
  wall(-0.18, -1.15, 0.18, -0.85);
}

// ---- Things ----

export type Thing = 'ball' | 'football' | 'coin' | 'bat' | 'tree' | 'wicket';

const THINGS: Record<Thing, { width: number; height: number; paint: (ink: Ink) => void }> = {
  ball: {
    width: 48, height: 48,
    paint: (ink) => {
      ball(ink, 24, 24, 23, '#ff8a6a', '#a8281a');
      line(ink, CREAM, 2.5, [15, 4], [20, 16], [20, 32], [15, 44]);
    },
  },
  football: {
    width: 64, height: 64,
    paint: (ink) => {
      ball(ink, 32, 32, 31, '#ffffff', '#c9cfc6');
      const spot = (x: number, y: number, size: number) =>
        shape(ink, '#23323f', ...Array.from({ length: 5 }, (_, corner): Spot => {
          const turn = (corner * 2 * Math.PI) / 5 - Math.PI / 2;
          return [x + Math.cos(turn) * size, y + Math.sin(turn) * size];
        }));
      spot(32, 32, 9);
      for (const [x, y] of [[32, 6], [57, 24], [48, 54], [16, 54], [7, 24]] as const) {
        line(ink, '#8b9690', 1.6, [32, 32], [x, y]);
        spot(x, y, 6);
      }
    },
  },
  coin: {
    width: 64, height: 64,
    paint: (ink) => {
      oval(ink, css(COLOURS.yellowEdge), 32, 34, 28);
      ball(ink, 32, 31, 28, '#ffe48d', YELLOW);
      ink.strokeStyle = css(COLOURS.yellowEdge);
      ink.lineWidth = 3;
      ink.beginPath();
      ink.arc(32, 31, 21, 0, Math.PI * 2);
      ink.stroke();
      ink.font = '900 28px Arial';
      ink.textAlign = 'center';
      ink.fillStyle = '#8a5a10';
      ink.fillText('₹', 32, 41);
    },
  },
  // The hands go at the top.
  bat: {
    width: 40, height: 190,
    paint: (ink) => {
      box(ink, '#23323f', 15, 2, 10, 62, 5);
      for (let y = 10; y < 56; y += 8) line(ink, css(COLOURS.coral), 2, [16, y], [24, y + 3]);
      box(ink, '#a8713a', 5, 58, 31, 128, 9);
      box(ink, fade(ink, [4, 0], [34, 0], '#f3d49a', '#d9a75f'), 4, 56, 29, 126, 9);
      box(ink, css(COLOURS.sign), 4, 92, 29, 30);
      ink.font = '900 11px Arial';
      ink.textAlign = 'center';
      ink.fillStyle = CREAM;
      ink.fillText('NSUT', 18.5, 111);
    },
  },
  tree: {
    width: 120, height: 170,
    paint: (ink) => {
      oval(ink, 'rgba(20,48,52,.3)', 66, 160, 40, 8);
      box(ink, fade(ink, [50, 0], [70, 0], '#a5714a', '#6e452a'), 52, 96, 16, 66, 5);
      for (const [x, y, size] of [[36, 74, 32], [84, 76, 32], [60, 46, 40]] as const) ball(ink, x, y, size, '#8cc06c', '#336f4a');
    },
  },
  wicket: {
    width: 60, height: 100,
    paint: (ink) => {
      for (const x of [10, 28, 46]) box(ink, fade(ink, [x, 0], [x + 7, 0], '#fbe3b4', '#c9954f'), x, 6, 7, 92, 3);
      box(ink, '#8a5a2b', 9, 2, 22, 5, 2);
      box(ink, '#8a5a2b', 31, 2, 22, 5, 2);
    },
  },
};

/** Returns the texture's name. */
export function thingPicture(scene: Phaser.Scene, thing: Thing): string {
  const { width, height, paint } = THINGS[thing];
  makeInkPicture(scene, `ground-${thing}`, width, height, paint);
  return `ground-${thing}`;
}

/** Puts a picture on the ground at a place. `metres` is how tall the whole picture is there. */
export function stand(
  picture: Phaser.GameObjects.Image,
  camera: Camera,
  place: Place,
  metres: number,
): Phaser.GameObjects.Image {
  const { x, y, size, far } = camera.see(place);
  const scale = (metres * size) / picture.height;
  return picture.setPosition(x, y).setScale(scale).setDepth(depthOf(far)).setVisible(far > 0.5);
}

/** Near things are drawn over far things. All of the ground is below 600. */
export const depthOf = (far: number): number => 500 - far;
/** For the buttons and the numbers, over the whole ground. */
export const HUD_DEPTH = 700;
