import bodyFont from './fonts/archivo-latin-600-normal.woff2?url';
import headingFont from './fonts/archivo-latin-900-italic.woff2?url';

// The colours and fonts of the whole game. Missions can use them too. No Phaser here.

export const COLOURS = {
  /** Behind everything, and for text on light colours. */
  deep: 0x0b1f24,
  /** Cards and buttons that aren't the main one. */
  panel: 0x1d4a53,
  /** Panels that are locked or quiet. */
  quiet: 0x12333a,
  /** Ordinary text. */
  cream: 0xfff5dc,
  /** Text that matters less. */
  faded: 0xa9c8c6,
  /** The main thing on the screen. */
  yellow: 0xffcb40,
  /** Good news. */
  mint: 0x7aeacd,
  /** Bad news. */
  coral: 0xff957a,
  /** The boards with names on the campus. */
  sign: 0x12506b,
  /** The edge under a yellow button. */
  yellowEdge: 0xb98312,
  /** The edge under a dark button. */
  panelEdge: 0x0a2126,
} as const;

/** Use as a `fontFamily`. Heading is heavy and slanted, for a few big words. */
export const FONTS = {
  heading: '"Archivo Heavy", "Arial Black", sans-serif',
  body: 'Archivo, Arial, sans-serif',
} as const;

/** Turns a colour like 0xffcb40 into text like '#ffcb40'. */
export const css = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

/** Between two colours: `by` 0 is all of the first, and 1 is all of the second. */
export function mix(first: number, second: number, by: number): string {
  const part = (shift: number) => {
    const [from, to] = [(first >> shift) & 255, (second >> shift) & 255];
    return Math.round(from + (to - from) * by) << shift;
  };
  return css(part(16) | part(8) | part(0));
}

/** The game doesn't wait longer than this for its fonts. */
const FONT_WAIT_MS = 4000;

/** Phaser draws each text once, so the fonts must be ready first. Without them, the game still starts. */
export async function loadFonts(): Promise<void> {
  const fonts = [new FontFace('Archivo Heavy', `url(${headingFont})`), new FontFace('Archivo', `url(${bodyFont})`)];
  const loaded = Promise.allSettled(fonts.map(async (font) => document.fonts.add(await font.load())));
  const tooSlow = new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS));
  await Promise.race([loaded, tooSlow]);
}
