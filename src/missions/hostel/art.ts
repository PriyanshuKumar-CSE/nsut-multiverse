import Phaser from 'phaser';
import { makePicture } from '../../core/picture';
import { CREAKY } from './logic';

// A fixed tilted camera: turns room positions (units of 80 game pixels) into screen positions
export function project(x: number, h: number, z: number) {
  const dy = h - 9, dz = z - 7.6, depth = -0.768 * dy - 0.64 * dz;
  return { x: 480 + (703 * x) / depth, y: 270 - (703 * (0.64 * dy - 0.768 * dz)) / depth, scale: 703 / depth };
}
export const place = (gx: number, gy: number, h = 0) => project((gx - 480) / 80, h, (gy - 330) / 80);

const shade = (c: number, k: number) =>
  (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);

// A 3D block standing at height y: draws the side, front and top faces the camera can see
export function box(g: Phaser.GameObjects.Graphics, x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
  const face = (k: number, pts: number[][]) =>
    g.fillStyle(shade(c, k)).fillPoints(pts.map(([a, b, e]) => project(a!, b!, e!)) as unknown as Phaser.Math.Vector2[], true);
  const l = x - w / 2, r = x + w / 2, f = z + d / 2, n = z - d / 2, t = y + h;
  const side = x < 0 ? r : l;
  face(0.62, [[side, y, n], [side, y, f], [side, t, f], [side, t, n]]);
  face(0.8, [[l, y, f], [r, y, f], [r, t, f], [l, t, f]]);
  face(1, [[l, t, n], [r, t, n], [r, t, f], [l, t, f]]);
}

export function drawRoom(g: Phaser.GameObjects.Graphics) {
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 14; i++) box(g, i - 6.5, -0.2, j - 2.5, 0.98, 0.2, 0.98, (i + j) % 2 ? 0xeed9ae : 0xf6e5bf);
  box(g, 0, 0, -3.1, 14.4, 2.4, 0.2, 0xd9bd91);
  box(g, 0, 0, -2.98, 14.4, 0.6, 0.04, 0x687069);
  for (const x of [-3.6, 3.6]) {
    box(g, x, 0.9, -2.96, 1.8, 1.2, 0.04, 0x1c2733);
    for (const dx of [-0.42, 0.42]) box(g, x + dx, 0.98, -2.92, 0.74, 1.04, 0.02, 0x35508f);
  }
  for (const [c, r] of CREAKY)
    for (let i = 0; i < 3; i++) box(g, c - 5.5, 0, r - 3.95 + i * 0.32, 0.9, 0.03, 0.28, i % 2 ? 0xa96b33 : 0xc07f3f);
  // Two roommates' sides, drawn back to front: almirah, study table, bed
  for (const [x, color] of [[-6.45, 0xd9485a], [6.45, 0x2f7fd8]] as const) {
    box(g, x, 0, -2.4, 0.9, 1.9, 0.9, 0x4b5f5a);
    for (const dz of [-0.4, 0.4]) for (const dx of [-0.38, 0.38]) box(g, x + dx, 0, -0.9 + dz, 0.08, 0.65, 0.08, 0x6b4020);
    box(g, x, 0.65, -0.9, 0.9, 0.1, 1, 0xc9863f);
    box(g, x, 0.75, -1.1, 0.16, 0.35, 0.16, 0xffcb40);
    box(g, x, 0.75, -0.7, 0.4, 0.12, 0.3, color);
    box(g, x, 0, 0.4, 1, 0.9, 0.12, 0x8a4b2a);
    box(g, x, 0, 1.45, 1, 0.35, 1.95, 0x8a4b2a);
    box(g, x, 0.35, 1.45, 0.92, 0.18, 1.9, 0xfff8ea);
    box(g, x, 0.53, 0.75, 0.7, 0.14, 0.4, 0xffffff);
    box(g, x, 0.53, 1.75, 0.96, 0.1, 1.3, color);
  }
}

export const SHIRTS = [0x2fae68, 0x7a5bd1, 0x1ba6b8, 0xd8589f];

export function makeArt(scene: Phaser.Scene) {
  const person = (key: string, shirt: number, warden = false) =>
    makePicture(scene, key, 64, 112, (a) => {
      a.fillStyle(0x000000, 0.25).fillEllipse(34, 106, 48, 11);
      a.fillStyle(0x26344f).fillRect(18, 80, 11, 24).fillRect(35, 80, 11, 24);
      a.fillStyle(shirt).fillRoundedRect(13, 46, 38, 38, 7).fillRect(5, 49, 9, 28).fillRect(50, 49, 9, 28);
      a.fillStyle(0xa96f4c).fillRoundedRect(16, 14, 32, 32, 7).fillRect(5, 75, 9, 9).fillRect(50, 75, 9, 9);
      a.fillStyle(warden ? 0x1d2b3a : 0x1c1410).fillRoundedRect(14, 8, 36, 13, 5);
      a.fillStyle(0x14100e).fillRect(23, 27, 4, 5).fillRect(37, 27, 4, 5);
      if (warden) a.fillStyle(0x1c1410).fillRect(21, 36, 22, 6).fillStyle(0xfff3a0).fillRect(46, 72, 16, 8);
    });
  person('hostel-player', 0xf2a71b);
  person('hostel-warden', 0xa8834f, true);
  SHIRTS.forEach((c, i) => person(`hostel-mate${i}`, c));
  makePicture(scene, 'hostel-Kettle', 64, 64, (a) => {
    a.lineStyle(6, 0x2c2c38).strokeCircle(30, 22, 14);
    a.fillStyle(0xd93b4f).fillTriangle(42, 36, 62, 18, 46, 50).fillRoundedRect(12, 22, 36, 38, 12);
    a.fillStyle(0xff8a98).fillRect(19, 30, 6, 20).fillStyle(0x2c2c38).fillRect(18, 18, 24, 7);
  });
  makePicture(scene, 'hostel-Maggi', 64, 64, (a) => {
    a.fillStyle(0xffcb2b).fillRoundedRect(6, 20, 52, 38, 6).fillStyle(0xd9262f).fillRect(6, 24, 52, 10);
    a.lineStyle(3, 0xfff6c9).strokeEllipse(20, 46, 16, 12).strokeEllipse(32, 46, 16, 12).strokeEllipse(44, 46, 16, 12);
  });
  makePicture(scene, 'hostel-Water', 64, 64, (a) => {
    a.fillStyle(0x39b9e8).fillRoundedRect(19, 14, 26, 48, 8).fillStyle(0x165a9c).fillRect(25, 3, 14, 12);
    a.fillStyle(0xffffff, 0.7).fillRect(23, 22, 5, 30);
  });
}
