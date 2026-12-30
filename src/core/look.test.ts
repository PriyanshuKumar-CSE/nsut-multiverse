import { describe, expect, it } from 'vitest';
import { COLOURS, css, mix } from './look';

/** How far apart two colours are in brightness, from 1 to 21. Small text needs 4.5 to be easy to read. */
function contrast(one: number, other: number): number {
  const [light, dark] = [brightness(one), brightness(other)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function brightness(colour: number): number {
  const [red, green, blue] = [colour >> 16, (colour >> 8) & 255, colour & 255].map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

describe('the shared look', () => {
  it.each(['cream', 'yellow', 'mint', 'coral', 'faded'] as const)('%s text is easy to read on every dark panel', (name) => {
    for (const panel of [COLOURS.deep, COLOURS.panel]) expect(contrast(COLOURS[name], panel)).toBeGreaterThan(4.5);
  });

  it.each(['cream', 'yellow', 'mint', 'coral'] as const)('dark text is easy to read on %s', (name) => {
    expect(contrast(COLOURS.deep, COLOURS[name])).toBeGreaterThan(4.5);
  });

  it('writes colours the way web pages do', () => {
    expect(css(0xffcb40)).toBe('#ffcb40');
    expect(css(0x0000ff)).toBe('#0000ff');
  });

  it('mixes two colours', () => {
    expect(mix(0x000000, 0xffffff, 0)).toBe('#000000');
    expect(mix(0x000000, 0xffffff, 0.5)).toBe('#808080');
    expect(mix(0xff0000, 0x0000ff, 1)).toBe('#0000ff');
  });
});
