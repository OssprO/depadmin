import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { applyPalette } from '@/lib/palette';
import { currentPaletteQueryOptions } from '../api';

/** Puts today's palette on every screen, the login's too; draws nothing. */
export function SeasonalPalette() {
  const { data } = useQuery(currentPaletteQueryOptions);
  const palette = data?.palette ?? null;
  useEffect(() => applyPalette(palette), [palette]);
  return null;
}
