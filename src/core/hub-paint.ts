import Phaser from 'phaser';
import { HUB, LEAN, PATHS, PORTALS, TREES, VIEW, edges, type HubPortal } from './hub-map';
import { ball, box, fade, inside, line, oval, shape } from './ink';
import { COLOURS, FONTS, css, mix } from './look';
import type { Ink } from './picture';

// The Hub's pictures: a warm afternoon, with light from the left so the flat map looks solid.

/** How far the cliff hangs below the map. */
export const CLIFF = 64;
const SHADOW = 'rgba(20,48,52,.36)';
const WOOD = 0xb0683d;
const WALL = 0xf6e6c2;
const WALL_FOOT = 0xdcbf8b;
const PLINTH = 0x5b706c;
const BUSH = ['#8cc06c', '#336f4a'] as const;
const FULL_CIRCLE = Math.PI * 2;

/** The same picture every time, so the campus always looks the same. */
const sameEveryTime = (name: string) => new Phaser.Math.RandomDataGenerator([name]);

/** Daylight and clouds, all the way around the island. */
export function paintSky(ink: Ink): void {
  const { width, height } = VIEW;
  box(ink, fade(ink, [0, 0], [0, height], '#7dbfc2', '#d9ecd8'), 0, 0, width, height);
  const random = sameEveryTime('clouds');
  for (let cloud = 0; cloud < 26; cloud++) {
    const [x, y] = [random.between(0, width), random.between(0, height)];
    for (let puff = 0; puff < 5; puff++) oval(ink, 'rgba(255,250,236,.55)', x + puff * 24, y + Math.sin(puff * 2) * 7, 26, 15);
  }
}

/** The map as a floating island, with the shadows of everything tall. */
export function paintIsland(ink: Ink): void {
  const { width, height } = HUB;
  paintCliff(ink);
  inside(ink, () => ink.rect(0, 0, width, height), () => {
    paintGrass(ink);
    paintPaths(ink);
    paintFlowerBeds(ink);
    paintShadows(ink);
  });
  box(ink, '#2d6646', 0, height, width, 9);
}

function paintCliff(ink: Ink): void {
  const { width, height } = HUB;
  ink.fillStyle = fade(ink, [0, height], [0, height + CLIFF], '#a5683f', '#5a3422');
  ink.beginPath();
  ink.moveTo(0, height);
  for (let x = 0; x <= width; x += 40) {
    const wave = Math.sin(x * 0.021) * Math.cos(x * 0.0083);
    ink.lineTo(x, height + CLIFF * (0.62 + 0.36 * wave));
  }
  ink.lineTo(width, height);
  ink.fill();
}

function paintGrass(ink: Ink): void {
  const random = sameEveryTime('campus');
  const anywhere = () => [random.between(0, HUB.width), random.between(0, HUB.height)] as const;
  box(ink, fade(ink, [0, 0], [0, HUB.height], '#5d9a5f', '#417f55'), 0, 0, HUB.width, HUB.height);
  for (let patch = 0; patch < 90; patch++) {
    const colour = random.pick(['rgba(124,178,104,.25)', 'rgba(38,98,72,.18)']);
    oval(ink, colour, ...anywhere(), random.between(30, 110), random.between(16, 46));
  }
  for (let blade = 0; blade < 700; blade++) {
    const [x, y] = anywhere();
    line(ink, random.pick(['rgba(160,205,120,.5)', 'rgba(35,90,65,.45)']), 1.5, [x, y], [x + 2, y - 5]);
  }
}

function paintPaths(ink: Ink): void {
  for (const [edge, colour] of [[11, 'rgba(20,60,45,.35)'], [6, '#b98c5a']] as const) {
    for (const path of PATHS) {
      const { left, top } = edges(path);
      box(ink, colour, left - edge, top - edge, path.width + edge * 2, path.height + edge * 2, edge);
    }
  }
  const allPaths = () => {
    for (const path of PATHS) ink.rect(edges(path).left, edges(path).top, path.width, path.height);
  };
  inside(ink, allPaths, () => {
    const slab = 26;
    for (let x = 0; x < HUB.width; x += slab) {
      for (let y = 0; y < HUB.height; y += slab) {
        box(ink, (x + y) % (slab * 2) ? '#f1deb4' : '#e8d1a0', x, y, slab, slab);
        box(ink, 'rgba(255,255,255,.35)', x, y, slab, 2);
        box(ink, 'rgba(150,105,60,.28)', x, y + slab - 1, slab, 1);
        box(ink, 'rgba(150,105,60,.28)', x + slab - 1, y, 1, slab);
      }
    }
  });
}

/** At the corners of the lawns, away from where anyone walks. */
function paintFlowerBeds(ink: Ink): void {
  for (const x of [385, 895]) {
    for (const y of [245, 405, 490, 640]) {
      oval(ink, 'rgba(20,50,40,.3)', x + 7, y + 10, 22, 9);
      for (const across of [-12, 0, 12]) ball(ink, x + across, y, 11, ...BUSH);
      for (let flower = 0; flower < 6; flower++) {
        oval(ink, flower % 2 ? css(COLOURS.yellow) : '#ff8d73', x - 16 + flower * 6.4, y - 5 + (flower % 3) * 4, 2.4);
      }
    }
  }
}

function paintShadows(ink: Ink): void {
  ink.filter = 'blur(5px)'; // some phones ignore this, which only makes the edges sharper
  for (const { building, tall } of PORTALS) {
    const [across, down] = [tall * 0.62, tall * 0.3];
    const { left, right, top, bottom } = edges(building);
    shape(
      ink,
      SHADOW,
      [left, top],
      [right, top],
      [right + across, top + down],
      [right + across, bottom + down],
      [left + across, bottom + down],
      [left, bottom],
    );
  }
  for (const { x, y } of TREES) oval(ink, SHADOW, x + 26, y + 14, 40, 14, 0.3);
  ink.filter = 'none';
}

/** Room around a building's picture for the edge of its roof. */
export const EAVES = 6;

/** The right side, then the front, then the roof on top. `size` is how much bigger than the map to paint it. */
export function paintBuilding(ink: Ink, portal: HubPortal, size: number): void {
  const { building: { width, height }, tall, colour, sign } = portal;
  const lay = (...[a, b, c, d, x, y]: [number, number, number, number, number, number]) =>
    ink.setTransform(a * size, b * size, c * size, d * size, (x + EAVES) * size, (y + EAVES) * size);

  lay(0, -1, LEAN, 1, width, height);
  paintWall(ink, height, tall, 0.68);
  for (let y = 24; y + 34 < tall; y += 32) for (const x of [14, 60]) paintWindow(ink, x, y, 0.68);

  lay(1, 0, LEAN, 1, 0, height);
  paintWall(ink, width, tall, 1);
  paintSign(ink, sign, width, colour);
  for (let y = 58; y + 32 < tall; y += 32) for (const x of [14, 46, 124, 156]) paintWindow(ink, x, y, 1);

  lay(1, 0, 0, 1, 0, 0);
  paintRoof(ink, width, height, colour);
}

/** Darker below a `light` of 1. */
const lit = (colour: number, light: number) => mix(colour, 0x000000, 1 - light);

function paintWall(ink: Ink, width: number, height: number, light: number): void {
  box(ink, fade(ink, [0, 0], [0, height], lit(WALL, light), lit(WALL_FOOT, light)), 0, 0, width, height);
  box(ink, lit(PLINTH, light), 0, height - 14, width, 14);
  box(ink, lit(WOOD, light), 0, 0, width, 8);
  box(ink, 'rgba(70,40,20,.22)', 0, 8, width, 5);
}

function paintWindow(ink: Ink, x: number, y: number, light: number): void {
  const frame = lit(0x3b4a4a, light);
  box(ink, frame, x - 2, y - 2, 24, 24, 2);
  box(ink, fade(ink, [0, y], [0, y + 20], lit(0xfff0b8, light), lit(0x7fb08a, light)), x, y, 20, 20, 1);
  box(ink, frame, x + 9, y, 2, 20);
  box(ink, lit(0xfff8e4, light), x - 4, y + 21, 28, 4, 1);
}

function paintSign(ink: Ink, sign: string, width: number, colour: number): void {
  box(ink, 'rgba(60,35,20,.35)', 12, 20, width - 20, 32, 4);
  box(ink, css(COLOURS.sign), 10, 16, width - 20, 32, 4);
  box(ink, css(colour), 10, 44, width - 20, 4, 2);
  ink.font = `27px ${FONTS.heading}`;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = css(COLOURS.cream);
  ink.fillText(sign, width / 2, 31, width - 34);
}

/** With a water tank, a mat in the Dimension's colour, solar panels and one plant that nobody waters. */
function paintRoof(ink: Ink, width: number, height: number, colour: number): void {
  box(ink, mix(WOOD, 0xffffff, 0.12), -4, -4, width + 8, height + 6, 5);
  box(ink, '#8e5230', 6, 6, width - 12, height - 14, 3);
  box(ink, '#d9bd88', 6, 13, width - 12, height - 21, 2);
  for (let x = 28; x < width - 14; x += 22) box(ink, 'rgba(130,90,50,.22)', x, 13, 1.5, height - 21);
  for (let y = 24; y < height - 12; y += 22) box(ink, 'rgba(130,90,50,.22)', 6, y, width - 12, 1.5);

  box(ink, 'rgba(60,30,20,.25)', 28, 34, 42, 34, 8);
  box(ink, '#27363a', 22, 38, 34, 24, 7);
  oval(ink, '#43585c', 39, 38, 17, 7);
  box(ink, mix(colour, 0xffffff, 0.12), 74, 30, 40, 42, 4);
  box(ink, 'rgba(255,255,255,.4)', 79, 35, 30, 32, 3);
  for (const x of [126, 152]) {
    shape(ink, '#1f4f6b', [x, 60], [x + 6, 32], [x + 26, 32], [x + 20, 60]);
    line(ink, '#7fb6c9', 1, [x + 3, 46], [x + 23, 46]);
    line(ink, '#7fb6c9', 1, [x + 10, 60], [x + 16, 32]);
  }
  ball(ink, 20, 76, 9, ...BUSH);
}

export const TREE = { width: 72, height: 104 } as const;

export function paintRoundTree(ink: Ink): void {
  box(ink, '#7a4d2d', 32, 62, 9, 42, 3);
  box(ink, 'rgba(0,0,0,.2)', 37, 62, 4, 42);
  for (const [x, y, size] of [[46, 52, 24], [24, 50, 22], [36, 32, 29]] as const) ball(ink, x, y, size, '#9ccb70', '#2f6b49');
  for (const [x, y] of [[28, 22], [44, 36], [20, 46]] as const) oval(ink, 'rgba(215,235,150,.35)', x, y, 7, 4, -0.5);
}

export function paintPineTree(ink: Ink): void {
  const middle = TREE.width / 2;
  box(ink, '#7a4d2d', 32, 78, 9, 26, 3);
  for (const [top, bottom, half] of [[42, 92, 32], [22, 66, 26], [2, 42, 19]] as const) {
    ink.fillStyle = fade(ink, [middle - half, 0], [middle + half, 0], '#7db365', '#255a45');
    ink.beginPath();
    ink.moveTo(middle, top);
    ink.quadraticCurveTo(middle + half * 0.5, bottom - 14, middle + half, bottom - 6);
    ink.quadraticCurveTo(middle, bottom + 7, middle - half, bottom - 6);
    ink.quadraticCurveTo(middle - half * 0.5, bottom - 14, middle, top);
    ink.fill();
  }
}

/** The arch's doorway is centred on `middle`. */
export const ARCH = { width: 90, height: 84, middle: 36 } as const;

export function paintArch(ink: Ink, colour: number): void {
  const thickness = 14;
  for (let back = thickness; back > 0; back--) {
    archShape(ink, ARCH.middle + back, 34, 80 - back * 0.3, mix(0x7c5a3c, 0x000000, (back / thickness) * 0.4));
  }
  archShape(ink, ARCH.middle, 34, 80, '#e9d2a4');
  archShape(ink, ARCH.middle, 28, 73, mix(colour, COLOURS.sign, 0.25));
  archShape(ink, ARCH.middle, 22, 66, '#0e2b33');
  for (const x of [2, 58]) box(ink, 'rgba(120,80,40,.35)', x, 58, 11, 2);
  box(ink, css(COLOURS.yellow), ARCH.middle - 5, 3, 10, 9, 2);
}

function archShape(ink: Ink, middle: number, half: number, tall: number, colour: string): void {
  const floor = 82;
  ink.fillStyle = colour;
  ink.beginPath();
  ink.ellipse(middle, floor - tall + half * 1.1, half, half * 1.1, 0, Math.PI, 0);
  ink.lineTo(middle + half, floor);
  ink.lineTo(middle - half, floor);
  ink.fill();
}

export const SWIRL_SIZE = 104;

/** The part of a Portal that turns: three ribbons of light. */
export function paintSwirl(ink: Ink, colour: number): void {
  ink.translate(SWIRL_SIZE / 2, SWIRL_SIZE / 2);
  oval(ink, mix(colour, 0x0e2b33, 0.72), 0, 0, 46);
  const ribbon = Array.from({ length: 16 }, (_, step) => {
    const [angle, away] = [step * 0.17, 4 + step * 2.6];
    return [Math.cos(angle) * away, Math.sin(angle) * away] as const;
  });
  for (let arm = 0; arm < 3; arm++) {
    ink.rotate(FULL_CIRCLE / 3);
    for (const [thick, alpha] of [[13, 0.35], [6, 0.9]] as const) {
      ink.globalAlpha = alpha;
      line(ink, mix(colour, 0xffffff, 0.3), thick, ...ribbon);
    }
  }
  ink.globalAlpha = 1;
  oval(ink, '#fff8e6', 0, 0, 7);
}

export const BEAM_WIDTH = 64;

/** Light that is strongest at the ground and gone at the top. */
export function paintBeam(ink: Ink, colour: number, tall: number): void {
  ink.fillStyle = fade(ink, [0, 0], [0, tall], 'rgba(255,255,255,0)', css(colour));
  ink.beginPath();
  ink.moveTo(0, 0);
  ink.lineTo(BEAM_WIDTH, 0);
  ink.lineTo(58, tall - 9);
  ink.ellipse(BEAM_WIDTH / 2, tall - 9, 26, 9, 0, 0, Math.PI);
  ink.fill();
}
