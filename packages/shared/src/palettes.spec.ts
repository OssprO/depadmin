import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  MIN_CONTRAST,
  PALETTE_IDS,
  PALETTES,
  paletteProblems,
  schedulePaletteRequestSchema,
} from './palettes.js';

describe('palettes', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    // The grey Tailwind calls gray-500 on white, a known 4.83:1.
    expect(contrastRatio('#6b7280', '#ffffff')).toBeCloseTo(4.83, 2);
    expect(() => contrastRatio('red', '#ffffff')).toThrow();
  });

  it('ships only palettes that pass WCAG AA in both themes', () => {
    expect(PALETTE_IDS.length).toBeGreaterThanOrEqual(4);
    for (const id of PALETTE_IDS) expect(paletteProblems(PALETTES[id]), id).toEqual([]);
  });

  it('tells why a palette fails', () => {
    const faint = {
      name: 'Pálida',
      light: { primary: '#f0f0f0', primaryForeground: '#ffffff' },
      dark: { primary: '#fda4af', primaryForeground: '#4c0519' },
    };
    expect(paletteProblems(faint)).toEqual([
      'Tema claro: el texto no contrasta con el acento',
      'Tema claro: el acento no contrasta con el fondo #ffffff',
    ]);
    expect(MIN_CONTRAST).toBe(4.5);
  });

  it('accepts a schedule of known palettes, in order', () => {
    expect(
      schedulePaletteRequestSchema.safeParse({
        palette: 'navidad',
        from: '2026-12-01',
        to: '2026-12-31',
      }).success,
    ).toBe(true);
    expect(
      schedulePaletteRequestSchema.safeParse({
        palette: 'otra',
        from: '2026-12-01',
        to: '2026-12-31',
      }).success,
    ).toBe(false);
    expect(
      schedulePaletteRequestSchema.safeParse({
        palette: 'navidad',
        from: '2026-12-31',
        to: '2026-12-01',
      }).success,
    ).toBe(false);
  });
});
