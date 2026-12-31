// The Attendance Police and other small pictures, in the same style as the Avatars.

import { walkingStep, type Step } from '../../core/avatar-art';
import { box, fade, inside, line, oval, shape } from '../../core/ink';
import { COLOURS, FONTS, css } from '../../core/look';
import { makeInkPicture, type Ink } from '../../core/picture';
import { SCREEN } from '../../core/screen';
import { CORRIDORS, COURTYARDS, PLAN, ROOMS, type Shape } from './map';

// The same size as an Avatar's drawing, with the feet at y 70.
const OFFICER = { width: 56, height: 78, middle: 28 } as const;
const HUB_SCALE = 0.86;

const [UNIFORM, SLEEVES, LEGS, SKIN, CAP, BRIM, DARK] = ['#9a7646', '#7a5a32', '#6a4d2b', '#d99a6c', '#5f4526', '#3a2a18', '#2b1a14'];

/** `size` 1 is as big as an Avatar in the Hub. */
export function officerPicture(scene: Phaser.Scene, step: Step, size = 1): string {
  const name = `blocks-officer:${step}:${size}`;
  const scale = HUB_SCALE * size;
  makeInkPicture(scene, name, OFFICER.width * scale, OFFICER.height * scale, (ink) => {
    ink.scale(scale, scale);
    paintOfficer(ink, step);
    // Light from the left, only where there is an officer. The shadow goes underneath.
    ink.globalCompositeOperation = 'source-atop';
    box(ink, fade(ink, [12, 0], [46, 14], 'rgba(255,245,210,.28)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.34)'), 0, 0, OFFICER.width, OFFICER.height);
    ink.globalCompositeOperation = 'destination-over';
    oval(ink, 'rgba(20,48,52,.32)', 31, 71, 18, 5);
  });
  return name;
}
export const officerStep = walkingStep;

// The card picture, card.svg, is a copy of this.
function paintOfficer(ink: Ink, step: Step): void {
  const { middle } = OFFICER;
  const neck = step === 'standing' ? 36 : 34.5;
  const head = neck - 11;
  const lifted = { left: step === 'left' ? 4 : 0, right: step === 'right' ? 4 : 0 };
  for (const [x, up] of [[-6, lifted.left], [6, lifted.right]] as const) {
    box(ink, LEGS!, middle + x - 5.5, 53, 11, 15 - up, 3);
    box(ink, DARK!, middle + x - 6.5, 65 - up, 13, 6, 3);
  }
  for (const [side, swing] of [[-1, lifted.right / 2], [1, lifted.left / 2]] as const) {
    box(ink, SLEEVES!, middle + side * 13 - 4.5, neck + 3 + swing, 9, 18, 4.5);
    oval(ink, SKIN!, middle + side * 13, neck + 22 + swing, 3.8);
  }
  box(ink, UNIFORM!, middle - 13, neck - 1, 26, 24, 8);
  box(ink, BRIM!, middle - 13, neck + 16, 26, 3.6);
  box(ink, css(COLOURS.yellow), middle - 2.8, neck + 15.4, 5.6, 4.8, 1);
  box(ink, css(COLOURS.yellow), middle + 4, neck + 4, 6, 3, 1);
  // The register. Your name is not in it.
  box(ink, css(COLOURS.cream), middle - 20, neck + 8, 11, 14, 1.5);
  for (const down of [11, 14, 17]) box(ink, css(COLOURS.coral), middle - 18, neck + down, 7, 1.4);

  oval(ink, SKIN!, middle, head, 12.5, 13);
  for (const side of [-1, 1]) {
    oval(ink, css(COLOURS.cream), middle + side * 5, head + 0.6, 3.2);
    oval(ink, DARK!, middle + side * 5 + 0.7, head + 0.9, 1.7);
    line(ink, DARK!, 2, [middle + side * 9, head - 5], [middle + side * 2.4, head - 2.6]);
    oval(ink, DARK!, middle + side * 3.8, head + 6.8, 4.8, 2.1, side * 0.2);
  }
  oval(ink, CAP!, middle, head - 10.5, 15, 7.4);
  box(ink, BRIM!, middle - 13.5, head - 9, 27, 4.4, 2.2);
  oval(ink, css(COLOURS.yellow), middle, head - 12, 2.8);
}

export function makeSmallPictures(scene: Phaser.Scene): void {
  makeInkPicture(scene, 'blocks-key', 84, 48, (ink) => {
    ink.scale(2, 2);
    for (const [colour, thick] of [[css(COLOURS.deep), 10], [css(COLOURS.yellow), 5]] as const) {
      ink.strokeStyle = colour;
      ink.lineWidth = thick;
      ink.lineCap = 'round';
      ink.beginPath();
      ink.arc(12, 11, 5.5, 0, Math.PI * 2);
      ink.moveTo(18, 11);
      ink.lineTo(36, 11);
      ink.moveTo(30, 11);
      ink.lineTo(30, 17);
      ink.moveTo(36, 11);
      ink.lineTo(36, 16);
      ink.stroke();
    }
  });
  makeInkPicture(scene, 'blocks-puff', 24, 24, (ink) => oval(ink, 'rgba(255,248,226,.85)', 12, 12, 11));
  makeInkPicture(scene, 'blocks-spark', 20, 20, (ink) => shape(ink, css(COLOURS.yellow), [10, 0], [12.5, 7.5], [20, 10], [12.5, 12.5], [10, 20], [7.5, 12.5], [0, 10], [7.5, 7.5]));
  makeGlow(scene);
  makeDarkness(scene);
}

/** Red edges, for when someone is after the player. */
function makeGlow(scene: Phaser.Scene): void {
  const { width, height } = SCREEN;
  makeInkPicture(scene, 'blocks-glow', width, height, (ink) => {
    for (const [from, to] of [[[0, 0], [120, 0]], [[width, 0], [width - 120, 0]], [[0, 0], [0, 100]], [[0, height], [0, height - 100]]] as const) {
      box(ink, fade(ink, from, to, 'rgba(255,84,60,.7)', 'rgba(255,84,60,0)'), 0, 0, width, height);
    }
  });
}

/** Night, with a pool of light in the middle. It is stretched a lot, so it can be small. */
export const DARKNESS = { width: 2200, height: 1400 } as const;
function makeDarkness(scene: Phaser.Scene): void {
  const [width, height] = [DARKNESS.width / 4, DARKNESS.height / 4];
  makeInkPicture(scene, 'blocks-darkness', width, height, (ink) => {
    const light = ink.createRadialGradient(width / 2, height / 2, 24, width / 2, height / 2, 118);
    light.addColorStop(0, 'rgba(8,14,44,.1)');
    light.addColorStop(0.32, 'rgba(8,14,44,.36)');
    light.addColorStop(0.66, 'rgba(6,12,38,.72)');
    light.addColorStop(1, 'rgba(5,10,32,.88)');
    box(ink, light, 0, 0, width, height);
  });
}

const MINIMAP_SCALE = 0.105;
export const MINIMAP = { width: PLAN.width * MINIMAP_SCALE, height: 74, scale: MINIMAP_SCALE, top: 13 } as const;

export function makeMinimap(scene: Phaser.Scene): string {
  const size = 2;
  makeInkPicture(scene, 'blocks-minimap', MINIMAP.width * size, MINIMAP.height * size, (ink) => {
    ink.scale(size * MINIMAP_SCALE, size * MINIMAP_SCALE);
    ink.translate(0, -MINIMAP.top / MINIMAP_SCALE);
    const fill = (colour: number, shapes: readonly Shape[]) => {
      for (const corners of shapes) shape(ink, css(colour), ...corners.map(({ x, y }) => [x, y] as const));
    };
    fill(COLOURS.panel, ROOMS.map((room) => room.shape));
    fill(0x4b8c5b, COURTYARDS);
    fill(0xf1deb4, CORRIDORS);
  });
  return 'blocks-minimap';
}

/** The ending: a warm evening's last light, and nobody asking for your roll number. */
export function makeRoof(scene: Phaser.Scene): string {
  const { width, height } = SCREEN;
  makeInkPicture(scene, 'blocks-roof', width, height, (ink) => {
    box(ink, fade(ink, [0, 0], [0, 380], '#0b1f3a', '#27406b', '#b0647a', '#ffb06a'), 0, 0, width, 390);
    for (let star = 0; star < 90; star++) {
      const [x, y] = [(star * 137.5) % width, (star * star * 3.7) % 230];
      oval(ink, `rgba(255,250,225,${0.35 + (star % 5) * 0.13})`, x, y, star % 7 === 0 ? 2 : 1.1);
    }
    oval(ink, 'rgba(255,245,215,.14)', 742, 108, 66);
    oval(ink, '#fff3d0', 742, 108, 40);
    for (const [x, y, size] of [[728, 98, 8], [756, 120, 11], [748, 88, 5]] as const) oval(ink, 'rgba(214,190,140,.5)', x, y, size);
    // The rest of the campus, with somebody still in the library.
    for (const [x, across, tall] of [[-10, 130, 84], [132, 96, 122], [240, 160, 66], [412, 84, 104], [506, 140, 58], [656, 104, 92], [772, 76, 132], [858, 120, 74]] as const) {
      box(ink, '#1a3150', x, 372 - tall, across, tall + 10, 3);
      box(ink, '#26456a', x, 372 - tall, across, 7, 3);
      for (let wx = x + 12; wx < x + across - 12; wx += 18) {
        for (let wy = 388 - tall; wy < 350; wy += 19) if ((wx * 3 + wy) % 5 < 3) box(ink, (wx + wy) % 4 ? '#ffcb40' : '#7aeacd', wx, wy, 8, 9, 1);
      }
    }
    // The wall round the roof, in the Hub's colours.
    box(ink, fade(ink, [0, 352], [0, 404], '#c9a884', '#8d7466'), 0, 352, width, 52);
    box(ink, '#b86f4b', 0, 344, width, 13, 3);
    box(ink, 'rgba(255,225,180,.45)', 0, 345, width, 3);
    inside(ink, () => ink.rect(0, 402, width, 140), () => {
      box(ink, '#a58c74', 0, 402, width, 140);
      for (let x = -300; x < width + 300; x += 76) line(ink, 'rgba(60,40,50,.28)', 2, [x + (x - 480) * -0.16, 402], [x + (x - 480) * 0.34, 540]);
      for (const y of [424, 456, 500]) line(ink, 'rgba(60,40,50,.28)', 2, [0, y], [width, y]);
    });
    // Two tanks, solar panels and the hut over the stairs.
    for (const x of [566, 672]) {
      oval(ink, 'rgba(20,20,45,.4)', x + 60, 420, 62, 13);
      box(ink, fade(ink, [x, 0], [x + 92, 0], '#4d666b', '#27363a', '#182427'), x, 300, 92, 118, 13);
      oval(ink, '#5a757a', x + 46, 304, 43, 13);
      oval(ink, '#2b3d41', x + 46, 301, 15, 6);
      for (const y of [338, 366, 394]) line(ink, 'rgba(255,255,255,.12)', 2, [x + 4, y], [x + 88, y]);
    }
    for (const x of [806, 872]) {
      shape(ink, '#1f4f6b', [x, 424], [x + 18, 372], [x + 74, 372], [x + 56, 424]);
      for (const part of [0.33, 0.66]) line(ink, '#7fb6c9', 1.4, [x + 56 * part, 424], [x + 18 + 56 * part, 372]);
      line(ink, '#7fb6c9', 1.4, [x + 9, 398], [x + 65, 398]);
    }
    box(ink, fade(ink, [40, 0], [214, 0], '#ead6ac', '#a98c72'), 40, 214, 174, 208, 3);
    box(ink, '#4a5b58', 40, 404, 174, 18);
    box(ink, '#c27a52', 28, 200, 198, 22, 5);
    box(ink, '#0e2b33', 88, 288, 80, 134, 4);
    box(ink, fade(ink, [0, 294], [0, 422], '#ffe7a8', '#e0923f'), 94, 294, 68, 128, 3);
    for (let step = 0; step < 6; step++) box(ink, 'rgba(110,60,30,.35)', 94, 400 - step * 15, 68, 3);
    box(ink, css(COLOURS.sign), 70, 240, 116, 34, 5);
    box(ink, css(COLOURS.yellow), 70, 270, 116, 4, 2);
    ink.font = `22px ${FONTS.heading}`;
    ink.textAlign = 'center';
    ink.fillStyle = css(COLOURS.cream);
    ink.fillText('BLOCK 8A', 127, 264, 104);
  });
  return 'blocks-roof';
}
