import type { Ink } from './picture';

// Shapes for pictures drawn with `makeInkPicture`.

type Fill = string | CanvasGradient;
export type Spot = readonly [x: number, y: number];

export function box(ink: Ink, fill: Fill, x: number, y: number, width: number, height: number, corner = 0): void {
  ink.fillStyle = fill;
  ink.beginPath();
  ink.roundRect(x, y, width, height, corner);
  ink.fill();
}

/** x and y are the centre. */
export function oval(ink: Ink, fill: Fill, x: number, y: number, across: number, down = across, turn = 0): void {
  ink.fillStyle = fill;
  ink.beginPath();
  ink.ellipse(x, y, across, down, turn, 0, Math.PI * 2);
  ink.fill();
}

export function shape(ink: Ink, fill: Fill, ...corners: Spot[]): void {
  ink.fillStyle = fill;
  ink.beginPath();
  for (const [x, y] of corners) ink.lineTo(x, y);
  ink.fill();
}

export function line(ink: Ink, colour: string, thick: number, ...spots: Spot[]): void {
  ink.strokeStyle = colour;
  ink.lineWidth = thick;
  ink.lineCap = 'round';
  ink.lineJoin = 'round';
  ink.beginPath();
  for (const [x, y] of spots) ink.lineTo(x, y);
  ink.stroke();
}

export function fade(ink: Ink, [x1, y1]: Spot, [x2, y2]: Spot, ...colours: string[]): CanvasGradient {
  const gradient = ink.createLinearGradient(x1, y1, x2, y2);
  colours.forEach((colour, index) => gradient.addColorStop(index / (colours.length - 1), colour));
  return gradient;
}

/** A round thing, lit from the top left. */
export function ball(ink: Ink, x: number, y: number, size: number, light: string, dark: string): void {
  const gradient = ink.createRadialGradient(x - size * 0.4, y - size * 0.45, size * 0.1, x, y, size);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  oval(ink, gradient, x, y, size);
}

/** Draws only inside the shape made by `outline`. */
export function inside(ink: Ink, outline: () => void, draw: () => void): void {
  ink.save();
  ink.beginPath();
  outline();
  ink.clip();
  draw();
  ink.restore();
}
