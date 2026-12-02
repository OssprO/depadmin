import { z } from 'zod';
import { localDateSchema } from './units.js';

/** An accent and the text drawn on it, as `#rrggbb`. */
export interface AccentColors {
  readonly primary: string;
  readonly primaryForeground: string;
}

/** A palette of the catalog (phase 30b): accents only, for the light and the dark theme. */
export interface Palette {
  readonly name: string;
  readonly light: AccentColors;
  readonly dark: AccentColors;
}

/**
 * The palettes the app ships, which the superadmin schedules by date. They change only the
 * accents (buttons, links, the focus ring, the selected item), never money in and out nor
 * the background, and each passes WCAG AA in both themes (`paletteProblems`).
 */
export const PALETTES = {
  navidad: {
    name: 'Navidad',
    light: { primary: '#9f1239', primaryForeground: '#ffffff' },
    dark: { primary: '#fda4af', primaryForeground: '#4c0519' },
  },
  patrias: {
    name: 'Fiestas patrias',
    light: { primary: '#166534', primaryForeground: '#ffffff' },
    dark: { primary: '#86efac', primaryForeground: '#052e16' },
  },
  muertos: {
    name: 'Día de muertos',
    light: { primary: '#9a3412', primaryForeground: '#ffffff' },
    dark: { primary: '#fdba74', primaryForeground: '#431407' },
  },
  primavera: {
    name: 'Primavera',
    light: { primary: '#6b21a8', primaryForeground: '#ffffff' },
    dark: { primary: '#d8b4fe', primaryForeground: '#3b0764' },
  },
} as const satisfies Record<string, Palette>;

export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];

/**
 * The surfaces an accent sits on, as `frontend/src/index.css` defines them: the background
 * and the cards (`oklch(1 0 0)`; in the dark theme `oklch(0.145 0 0)` and `oklch(0.205 0 0)`).
 * Keep them in step with it.
 */
export const THEME_SURFACES = {
  light: ['#ffffff'],
  dark: ['#0a0a0a', '#171717'],
} as const;

/** WCAG AA for normal text: an accent is also used as text (links) and as the outline. */
export const MIN_CONTRAST = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

/** WCAG 2.1 relative luminance of an sRGB color. */
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The WCAG contrast ratio of two `#rrggbb` colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  if (!HEX.test(a) || !HEX.test(b)) throw new Error(`Not a #rrggbb color: ${a}, ${b}`);
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Why a palette would fail WCAG AA, in Spanish; empty when it passes. Its text must read on
 * its accent, and its accent on every surface of its theme.
 */
export function paletteProblems(palette: Palette): string[] {
  const problems: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const { primary, primaryForeground } = palette[theme];
    const label = theme === 'light' ? 'claro' : 'oscuro';
    if (contrastRatio(primary, primaryForeground) < MIN_CONTRAST) {
      problems.push(`Tema ${label}: el texto no contrasta con el acento`);
    }
    for (const surface of THEME_SURFACES[theme]) {
      if (contrastRatio(primary, surface) < MIN_CONTRAST) {
        problems.push(`Tema ${label}: el acento no contrasta con el fondo ${surface}`);
      }
    }
  }
  return problems;
}

export const paletteIdSchema = z.enum(PALETTE_IDS as [PaletteId, ...PaletteId[]], {
  error: 'Elige una paleta',
});

/** `POST /api/appearance/palettes`: a palette from one day to another, both included. */
export const schedulePaletteRequestSchema = z
  .object({ palette: paletteIdSchema, from: localDateSchema, to: localDateSchema })
  .refine((body) => body.from <= body.to, {
    path: ['to'],
    message: 'El último día no puede ser anterior al primero',
  });
export type SchedulePaletteRequest = z.infer<typeof schedulePaletteRequestSchema>;

export const paletteScheduleSchema = z.object({
  id: z.uuid(),
  palette: paletteIdSchema,
  from: localDateSchema,
  to: localDateSchema,
});
export type PaletteSchedule = z.infer<typeof paletteScheduleSchema>;

/** `GET /api/appearance/palettes`: today's and the ones ahead, earliest first. */
export const paletteSchedulesResponseSchema = z.array(paletteScheduleSchema);

/** `GET /api/appearance/palette` (public): today's palette and its last day, or none. */
export const currentPaletteResponseSchema = z.object({
  palette: paletteIdSchema.nullable(),
  until: localDateSchema.nullable(),
});
export type CurrentPaletteResponse = z.infer<typeof currentPaletteResponseSchema>;
