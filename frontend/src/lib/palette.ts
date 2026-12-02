import { PALETTES, type PaletteId } from '@depadmin/shared';

/** The variables `index.css` reads when the page has a palette (`:root[data-palette]`). */
const VARIABLES = [
  '--palette-primary',
  '--palette-primary-foreground',
  '--palette-primary-dark',
  '--palette-primary-foreground-dark',
] as const;

/**
 * Shows a palette of the catalog, or the usual colors with `null` (phase 30b). The colors
 * go in as CSS variables through the CSSOM, which the CSP allows (it forbids inline style
 * attributes and `<style>` elements, not this); `index.css` picks the light or the dark ones
 * with the system's theme, so only the accents change.
 */
export function applyPalette(id: PaletteId | null, root: HTMLElement = document.documentElement) {
  const palette = id ? PALETTES[id] : undefined;
  if (!palette) {
    delete root.dataset['palette'];
    for (const variable of VARIABLES) root.style.removeProperty(variable);
    return;
  }
  const values = [
    palette.light.primary,
    palette.light.primaryForeground,
    palette.dark.primary,
    palette.dark.primaryForeground,
  ];
  VARIABLES.forEach((variable, index) => root.style.setProperty(variable, values[index]!));
  root.dataset['palette'] = id!;
}
