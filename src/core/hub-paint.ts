import Phaser from 'phaser';
import { HUB, LEAN, PATHS, PORTALS, TREES, edges, type HubPortal } from './hub-map';
import type { Ink } from './picture';

// The Hub's pictures, drawn with light from the left so the flat map looks solid.

/** How far the cliff hangs below the map. */
export const CLIFF = 64;
const SHADOW = 'rgba(10,20,40,.3)';
const STONE = 0x9a93b5;
const FULL_CIRCLE = Math.PI * 2;

/** Lighter above 1, darker below. */
function shade(colour: number, by: number): string {
  const { r, g, b } = Phaser.Display.Color.IntegerToRGB(colour);
  const part = (value: number) => Math.min(255, Math.round(value * by));
  return `rgb(${part(r)},${part(g)},${part(b)})`;
}

function polygon(ink: Ink, colour: string, ...points: [number, number][]): void {
  ink.fillStyle = colour;
  ink.beginPath();
  for (const [x, y] of points) ink.lineTo(x, y);
  ink.fill();
}

function oval(ink: Ink, x: number, y: number, width: number, height: number, turn = 0): void {
  ink.beginPath();
  ink.ellipse(x, y, width, height, turn, 0, FULL_CIRCLE);
  ink.fill();
}

/** The map as a floating island, with the shadows of everything tall. */
export function paintIsland(ink: Ink): void {
  const { width, height } = HUB;
  paintCliff(ink);
  ink.save();
  ink.beginPath();
  ink.rect(0, 0, width, height);
  ink.clip();
  paintGrass(ink);
  paintPaths(ink);
  paintShadows(ink);
  ink.restore();
  ink.fillStyle = '#2f7040';
  ink.fillRect(0, height, width, 9);
}

function paintCliff(ink: Ink): void {
  const { width, height } = HUB;
  const soil = ink.createLinearGradient(0, height, 0, height + CLIFF);
  soil.addColorStop(0, '#7a5533');
  soil.addColorStop(1, '#3a2616');
  ink.fillStyle = soil;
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
  // The same seed every time, so the campus always looks the same.
  const random = new Phaser.Math.RandomDataGenerator(['campus']);
  const anywhere = () => [random.between(0, HUB.width), random.between(0, HUB.height)] as const;
  ink.fillStyle = '#3f8a50';
  ink.fillRect(0, 0, HUB.width, HUB.height);
  for (let patch = 0; patch < 70; patch++) {
    ink.fillStyle = random.pick(['#458f55', '#39814a', '#4a965a']);
    oval(ink, ...anywhere(), random.between(30, 90), random.between(18, 50));
  }
  for (let tuft = 0; tuft < 900; tuft++) {
    ink.fillStyle = random.pick(['#5aa869', '#2f7040', '#5aa869', '#e8d86a']);
    ink.fillRect(...anywhere(), 2, 3);
  }
}

function paintPaths(ink: Ink): void {
  for (const [edge, colour] of [[5, '#8f7d58'], [0, '#d6c196']] as const) {
    ink.fillStyle = colour;
    for (const path of PATHS) {
      const { left, top } = edges(path);
      ink.fillRect(left - edge, top - edge, path.width + edge * 2, path.height + edge * 2);
    }
  }
  ink.fillStyle = '#c7b185';
  for (const path of PATHS) {
    const { width, height } = path;
    const { left, top } = edges(path);
    for (let slab = 0; slab < Math.max(width, height); slab += 26) {
      if (width > height) ink.fillRect(left + slab, top, 2, height);
      else ink.fillRect(left, top + slab, width, 2);
    }
  }
}

function paintShadows(ink: Ink): void {
  for (const { building, tall } of PORTALS) {
    const [across, down] = [tall * 0.62, tall * 0.3];
    const { left, right, top, bottom } = edges(building);
    polygon(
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
  ink.fillStyle = SHADOW;
  for (const { x, y } of TREES) oval(ink, x + 30, y + 14, 38, 13, 0.3);
}

/** The right side, then the front, then the roof on top. */
export function paintBuilding(ink: Ink, { building, tall, colour, sign }: HubPortal): void {
  const { width, height } = building;
  ink.setTransform(0, -1, LEAN, 1, width, height);
  paintWall(ink, height, tall, colour, 0.62);
  ink.setTransform(1, 0, LEAN, 1, 0, height);
  paintWall(ink, width, tall, colour, 1, sign);
  ink.setTransform(1, 0, 0, 1, 0, 0);
  paintRoof(ink, width, height, colour);
}

function paintWall(ink: Ink, width: number, height: number, colour: number, light: number, sign?: string): void {
  const wall = ink.createLinearGradient(0, 0, 0, height);
  wall.addColorStop(0, shade(0xf1e6cf, light));
  wall.addColorStop(1, shade(0xd3c3a2, light));
  ink.fillStyle = wall;
  ink.fillRect(0, 0, width, height);
  ink.fillStyle = shade(colour, light);
  ink.fillRect(0, 0, width, 7);
  if (sign) paintSign(ink, sign, width);
  paintWindows(ink, width, height, light, sign ? 50 : 16);
  ink.fillStyle = 'rgba(0,0,0,.18)';
  ink.fillRect(0, height - 5, width, 5);
}

function paintSign(ink: Ink, sign: string, width: number): void {
  ink.fillStyle = '#1d1238';
  ink.fillRect(6, 11, width - 12, 32);
  ink.font = 'bold 26px monospace';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = '#ffffff';
  ink.fillText(sign, width / 2, 28);
}

function paintWindows(ink: Ink, width: number, height: number, light: number, top: number): void {
  const columns = Math.floor((width - 16) / 30);
  const gap = (width - columns * 18) / (columns + 1);
  for (let y = top; y + 22 < height; y += 26) {
    for (let column = 0; column < columns; column++) {
      const x = gap + column * (18 + gap);
      const isLit = (column * 7 + y) % 5 === 0;
      ink.fillStyle = shade(0x8a7a5c, light);
      ink.fillRect(x - 2, y - 2, 22, 21);
      ink.fillStyle = shade(isLit ? 0xffdf8a : 0x4a6c9c, light);
      ink.fillRect(x, y, 18, 16);
      ink.fillStyle = 'rgba(255,255,255,.25)';
      ink.fillRect(x, y, 18, 4);
    }
  }
}

function paintRoof(ink: Ink, width: number, height: number, colour: number): void {
  ink.fillStyle = shade(colour, 1);
  ink.fillRect(0, 0, width, height);
  ink.fillStyle = shade(colour, 0.62);
  ink.fillRect(7, 7, width - 14, height - 14);
  ink.fillStyle = shade(colour, 0.78);
  ink.fillRect(7, 14, width - 14, height - 21);
  for (const [x, y] of [[24, 26], [width - 58, 40]] as const) {
    ink.fillStyle = 'rgba(0,0,0,.25)';
    ink.fillRect(x + 5, y + 5, 34, 26);
    ink.fillStyle = '#c9ccd6';
    ink.fillRect(x, y, 34, 20);
    ink.fillStyle = '#8b90a0';
    ink.fillRect(x, y + 20, 34, 6);
  }
}

export const TREE = { width: 72, height: 104 } as const;

export function paintRoundTree(ink: Ink): void {
  ink.fillStyle = '#5a3d22';
  ink.fillRect(31, 66, 11, 38);
  for (const [x, y, size, colour] of [
    [36, 46, 34, '#1b4727'],
    [30, 40, 28, '#28643a'],
    [26, 33, 20, '#3a8450'],
    [22, 27, 10, '#5bab6e'],
  ] as const) {
    ink.fillStyle = colour;
    oval(ink, x, y, size, size);
  }
}

export function paintPineTree(ink: Ink): void {
  const middle = TREE.width / 2;
  ink.fillStyle = '#5a3d22';
  ink.fillRect(middle - 5, 80, 10, 24);
  for (const [top, bottom, half] of [[42, 90, 30], [22, 66, 24], [2, 42, 17]] as const) {
    polygon(ink, '#2f7a45', [middle, top], [middle, bottom], [middle - half, bottom - 7]);
    polygon(ink, '#1d5230', [middle, top], [middle, bottom], [middle + half, bottom - 7]);
  }
}

/** The arch's doorway is centred on `middle`. */
export const ARCH = { width: 90, height: 84, middle: 36 } as const;

export function paintArch(ink: Ink, colour: number): void {
  const thickness = 14;
  for (let back = thickness; back > 0; back--) {
    archShape(ink, ARCH.middle + back, 34, 80 - back * 0.3, shade(STONE, 0.5));
  }
  archShape(ink, ARCH.middle, 34, 80, shade(STONE, 1.08));
  archShape(ink, ARCH.middle, 28, 73, shade(colour, 0.95));
  archShape(ink, ARCH.middle, 23, 67, '#120825');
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

/** The part of a Portal that turns. */
export function paintSwirl(ink: Ink, colour: number): void {
  ink.translate(SWIRL_SIZE / 2, SWIRL_SIZE / 2);
  for (let arm = 0; arm < 4; arm++) {
    for (let step = 0; step < 14; step++) {
      const angle = (arm * Math.PI) / 2 + step * 0.2;
      const away = 6 + step * 3;
      const size = 2.4 + step * 0.4;
      ink.globalAlpha = 0.45 + step * 0.035;
      ink.fillStyle = shade(step % 3 === 0 ? 0xffffff : colour, 1);
      oval(ink, Math.cos(angle) * away, Math.sin(angle) * away, size, size);
    }
  }
}

export const BEAM_WIDTH = 64;

/** Light that is strongest at the ground and gone at the top. */
export function paintBeam(ink: Ink, colour: number, tall: number): void {
  const glow = ink.createLinearGradient(0, 0, 0, tall);
  glow.addColorStop(0, 'rgba(255,255,255,0)');
  glow.addColorStop(1, shade(colour, 1));
  ink.fillStyle = glow;
  ink.beginPath();
  ink.moveTo(0, 0);
  ink.lineTo(BEAM_WIDTH, 0);
  ink.lineTo(58, tall - 9);
  ink.ellipse(BEAM_WIDTH / 2, tall - 9, 26, 9, 0, 0, Math.PI);
  ink.fill();
}
