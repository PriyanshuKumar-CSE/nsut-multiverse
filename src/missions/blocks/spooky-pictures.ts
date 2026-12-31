// Pictures for the fest on the first floor, and for whatever is on the second.

import { box, fade, inside, line, oval, shape } from '../../core/ink';
import { COLOURS, FONTS, css } from '../../core/look';
import { makeInkPicture, type Ink } from '../../core/picture';
import type { Banner } from './hurdles';

const DARK = '#1a1430';
const CLOTHS = [['#e8503f', '#ffcb40'], ['#7d3fb0', '#7aeacd'], ['#1f8a7a', '#fff5dc'], ['#d6457f', '#ffcb40'], ['#2f5fb0', '#fff5dc']] as const;

/** How high a banner hangs, in the plan's units. */
export const HANGING = { low: 14, high: 28 } as const;
const SPARE = 6;

/** Paints a banner along its own slope. Returns its name, and where its top left corner goes in the plan. */
export function bannerPicture(scene: Phaser.Scene, { id, from, to, words }: Banner, index: number, scale: number): { name: string; x: number; y: number } {
  const name = `blocks-banner-${id}`;
  const [across, down] = [to.x - from.x, to.y - from.y];
  const x = from.x - SPARE;
  const y = Math.min(from.y, to.y) - HANGING.high - SPARE;
  const [width, height] = [across + SPARE * 2, Math.abs(down) + HANGING.high + SPARE * 2];
  const [cloth, trim] = CLOTHS[index % CLOTHS.length]!;
  makeInkPicture(scene, name, width * scale, height * scale, (ink) => {
    ink.scale(scale, scale);
    ink.translate(-x, -y);
    // From here, x goes along the banner and y goes straight down.
    ink.transform(1, down / across, 0, 1, from.x, from.y - HANGING.high);
    line(ink, DARK, 1, [-4, -1], [across + 4, -1]);
    const tall = HANGING.high - HANGING.low;
    box(ink, 'rgba(20,10,40,.35)', 0.8, 1.2, across, tall, 0.5);
    box(ink, fade(ink, [0, 0], [0, tall], cloth, cloth, '#00000055'), 0, 0, across, tall, 0.5);
    box(ink, cloth, 0, 0, across, tall - 2, 0.5);
    box(ink, trim, 0, 0, across, 1.6);
    box(ink, trim, 0, tall - 3.4, across, 1.2);
    for (let fold = 5; fold < across; fold += 8) box(ink, 'rgba(255,255,255,.13)', fold, 0, 2, tall - 2);
    const flags = Math.round(across / 5);
    for (let flag = 0; flag < flags; flag++) {
      const left = (flag * across) / flags;
      shape(ink, flag % 2 ? trim : cloth, [left, tall - 2], [left + across / flags, tall - 2], [left + across / flags / 2, tall + 2.4]);
    }
    ink.font = `7.5px ${FONTS.heading}`;
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillStyle = css(COLOURS.cream);
    ink.strokeStyle = DARK;
    ink.lineWidth = 1.2;
    ink.strokeText(words, across / 2, tall / 2 - 0.6, across - 3);
    ink.fillText(words, across / 2, tall / 2 - 0.6, across - 3);
  });
  return { name, x, y };
}

export const BULB_SIZE = 38;
export const BULBS = [COLOURS.yellow, COLOURS.coral, COLOURS.mint, 0xff8ad1] as const;

/** A senior who never got to 75%. The feet would be at y 74, if there were any. */
function paintGhost(ink: Ink): void {
  ink.fillStyle = fade(ink, [0, 6], [0, 78], '#f2fbff', '#bfe3f2', 'rgba(150,205,235,.25)');
  ink.beginPath();
  ink.moveTo(10, 70);
  ink.bezierCurveTo(6, 40, 6, 6, 28, 6);
  ink.bezierCurveTo(50, 6, 50, 40, 46, 70);
  for (const [x, y] of [[40, 63], [34, 72], [28, 64], [22, 72], [16, 63], [10, 70]] as const) ink.lineTo(x, y);
  ink.fill();
  for (const side of [-1, 1]) {
    oval(ink, '#e2f4fb', 28 + side * 20, 42, 5, 8, side * -0.5);
    oval(ink, '#16203f', 28 + side * 7.5, 26, 4.6, 6.4);
    oval(ink, '#ff6a55', 28 + side * 7.5 + 0.8, 27.5, 1.6, 2.2);
    line(ink, '#16203f', 1.8, [28 + side * 13, 16.5], [28 + side * 5, 18.5]);
  }
  oval(ink, '#16203f', 28, 39, 5, 6.5);
  // The ID card is still valid.
  line(ink, '#2f7f86', 1.6, [19, 45], [27, 54]);
  line(ink, '#2f7f86', 1.6, [37, 45], [29, 54]);
  box(ink, '#fff5dc', 21, 53, 14, 10, 1.5);
  ink.font = `6px ${FONTS.heading}`;
  ink.textAlign = 'center';
  ink.fillStyle = '#d6452f';
  ink.fillText('74.9', 28, 60.4);
}

/** A cloth with someone inside it. */
function paintTangle(ink: Ink): void {
  shape(ink, '#e8503f', [6, 66], [4, 30], [14, 8], [30, 2], [46, 10], [54, 34], [50, 66], [40, 60], [30, 68], [18, 60]);
  shape(ink, '#ffcb40', [5, 40], [20, 26], [40, 22], [53, 28], [54, 36], [38, 31], [22, 35], [6, 50]);
  line(ink, 'rgba(60,10,30,.4)', 2, [16, 12], [22, 30], [16, 56]);
  line(ink, 'rgba(60,10,30,.4)', 2, [42, 12], [36, 30], [42, 54]);
  for (const x of [23, 37]) {
    oval(ink, '#fff8e6', x, 18, 4.4);
    oval(ink, DARK, x + 0.8, 18.6, 2);
  }
}

/** Lemon and chillies, hung on doors to keep trouble out. It has not worked. */
function paintCharm(ink: Ink): void {
  line(ink, '#3a2a18', 1.5, [12, 0], [12, 40]);
  oval(ink, '#f2d23a', 12, 14, 6.5, 5.5);
  oval(ink, 'rgba(255,255,255,.6)', 10, 12, 2, 1.4);
  for (const [y, side] of [[21, -1], [24, 1], [28, -1], [31, 1]] as const) {
    line(ink, '#3f9a4a', 3.4, [12, y], [12 + side * 7, y + 5]);
    line(ink, '#8fd077', 1, [12 + side * 1.5, y + 0.4], [12 + side * 5, y + 3]);
  }
}

const FOG = 512;

export function makeSpookyPictures(scene: Phaser.Scene): void {
  makeInkPicture(scene, 'blocks-ghost', 224, 320, (ink) => {
    ink.scale(4, 4);
    paintGhost(ink);
  });
  makeInkPicture(scene, 'blocks-tangle', 58, 70, paintTangle);
  makeInkPicture(scene, 'blocks-charm', 24, 42, paintCharm);
  BULBS.forEach((colour, index) => {
    makeInkPicture(scene, `blocks-bulb-${index}`, BULB_SIZE, BULB_SIZE, (ink) => {
      const middle = BULB_SIZE / 2;
      const glow = ink.createRadialGradient(middle, middle, 1, middle, middle, middle);
      glow.addColorStop(0, `${css(colour)}ff`);
      glow.addColorStop(0.35, `${css(colour)}88`);
      glow.addColorStop(1, `${css(colour)}00`);
      oval(ink, glow, middle, middle, middle);
      oval(ink, css(colour), middle, middle, 4.4);
      oval(ink, '#fffdf2', middle, middle, 2.2);
    });
  });
  makeInkPicture(scene, 'blocks-halo', 128, 128, (ink) => {
    const glow = ink.createRadialGradient(64, 64, 4, 64, 64, 64);
    glow.addColorStop(0, 'rgba(170,225,255,.55)');
    glow.addColorStop(1, 'rgba(170,225,255,0)');
    oval(ink, glow, 64, 64, 64);
  });
  // Each cloud is painted again on the other sides, so that the tiles join up.
  makeInkPicture(scene, 'blocks-fog', FOG, FOG, (ink) => {
    for (let cloud = 0; cloud < 26; cloud++) {
      const [x, y, size] = [(cloud * 197) % FOG, (cloud * cloud * 61) % FOG, 60 + ((cloud * 37) % 70)];
      for (const right of [-FOG, 0, FOG]) {
        for (const down of [-FOG, 0, FOG]) {
          const puff = ink.createRadialGradient(x + right, y + down, 0, x + right, y + down, size);
          puff.addColorStop(0, 'rgba(178,205,225,.32)');
          puff.addColorStop(1, 'rgba(178,205,225,0)');
          oval(ink, puff, x + right, y + down, size, size * 0.55);
        }
      }
    }
  });
}

// ---- Painted into the building ----

/** A student who has been here since the last strike. `isFacingUp` shows them from behind. */
export function paintSkeleton(ink: Ink, x: number, y: number, look: number, isFacingUp: boolean): void {
  const shirt = ['#3d3a5c', '#2f4a55', '#4d3550', '#3f4a3a'][look % 4]!;
  oval(ink, 'rgba(20,15,40,.35)', x + 1.4, y + 0.6, 5.4, 2.2);
  box(ink, shirt, x - 4.4, y - 7.5, 8.8, 8, 3);
  if (!isFacingUp) for (const rib of [-5.4, -3.6, -1.8]) line(ink, '#dfe3d2', 0.8, [x - 2.6, y + rib], [x + 2.6, y + rib]);
  oval(ink, '#eceadb', x, y - 11.2, 4.6, 4.8);
  if (isFacingUp) {
    line(ink, '#a8a592', 0.6, [x - 1, y - 15], [x + 0.6, y - 12.6], [x - 0.6, y - 10.6]);
    return;
  }
  box(ink, '#eceadb', x - 2.5, y - 8.6, 5, 2.8, 0.8);
  for (const side of [-1, 1]) {
    oval(ink, DARK, x + side * 1.9, y - 11, 1.4, 1.6);
    oval(ink, look % 3 ? css(COLOURS.mint) : '#ff6a55', x + side * 1.9, y - 10.8, 0.5);
  }
  for (const tooth of [-1.4, 0, 1.4]) line(ink, DARK, 0.4, [x + tooth, y - 7.6], [x + tooth, y - 6.2]);
}

export function paintSpookyTeacher(ink: Ink, x: number, y: number, look: number): void {
  const cloth = look % 2 ? '#2c4247' : '#54243b';
  oval(ink, 'rgba(20,15,40,.4)', x + 1.6, y + 0.6, 6, 2.4);
  box(ink, cloth, x - 4, y - 8, 8, 8.6, 1.6);
  box(ink, cloth, x - 5, y - 15, 10, 10, 3.4);
  for (const rib of [-12.6, -10.6, -8.6]) line(ink, '#dfe3d2', 0.9, [x - 2.8, y + rib], [x + 2.8, y + rib]);
  oval(ink, '#eceadb', x, y - 18.8, 4.9, 5.1);
  box(ink, '#eceadb', x - 2.6, y - 16, 5.2, 3, 0.8);
  for (const side of [-1, 1]) {
    oval(ink, DARK, x + side * 2, y - 18.8, 1.6, 1.8);
    oval(ink, '#ff6a55', x + side * 2, y - 18.6, 0.7);
    ink.strokeStyle = '#8a8674';
    ink.lineWidth = 0.6;
    ink.strokeRect(x + side * 2 - 1.8, y - 20.6, 3.6, 3.4);
  }
  // Still holding the duster.
  box(ink, '#8e5230', x + 5, y - 9, 4, 2.4, 0.4);
}

export function paintSpookyBoard(ink: Ink, x: number, y: number, look: number): void {
  box(ink, '#4a2f22', x - 19, y - 14.4, 38, 11.4, 0.8);
  box(ink, '#132f2b', x - 18, y - 13.4, 36, 9.4, 0.4);
  ink.font = `6.2px ${FONTS.heading}`;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = '#ff7a66';
  ink.fillText(['STAY FOREVER', '75% OR ELSE', 'NO EXIT', 'ROLL NO. 13'][look % 4]!, x, y - 8.6, 33);
}

/** In the corner of a room, for as long as anyone remembers. */
export function paintCobweb(ink: Ink, x: number, y: number, right: number, down: number): void {
  const reach = 15;
  inside(ink, () => ink.rect(x - 20, y - 20, 40, 40), () => {
    for (const turn of [0.05, 0.4, 0.78, 1.17, 1.52]) line(ink, 'rgba(235,240,250,.5)', 0.5, [x, y], [x + right * Math.cos(turn) * reach, y + down * Math.sin(turn) * reach]);
    for (const far of [5, 9, 13]) {
      const spots = [0.05, 0.4, 0.78, 1.17, 1.52].map((turn): [number, number] => [x + right * Math.cos(turn) * far, y + down * Math.sin(turn) * far]);
      line(ink, 'rgba(235,240,250,.42)', 0.45, ...spots);
    }
  });
}
