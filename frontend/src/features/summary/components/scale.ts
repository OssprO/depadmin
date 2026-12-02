// What the summary's charts share: their scale, their axis labels and their columns.

/** A round step that splits `span` in about `count` parts: 1, 2, 2.5 or 5 times a power of 10. */
export function niceStep(span: number, count: number): number {
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normal = raw / magnitude;
  const nice = normal <= 1 ? 1 : normal <= 2 ? 2 : normal <= 2.5 ? 2.5 : normal <= 5 ? 5 : 10;
  return nice * magnitude;
}

/** The axis's ticks, in centavos: round values covering `min` to `max`, the ends included. */
export function ticksFor(min: number, max: number, count = 4): number[] {
  const top = max > min ? max : min + 100_00;
  const step = niceStep(top - min, count);
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(top / step) * step;
  return Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
}

const compact = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });

/** An axis label, in pesos and short: "$2.5k" (without the space Intl puts before the "k"). */
export const axisLabel = (centavos: number) =>
  `$${compact.format(centavos / 100).replace(/\s/g, '')}`;

/** A column grown from its baseline: its top corners rounded (4 px), its base square. */
export function columnPath(x: number, y: number, width: number, height: number): string {
  if (height <= 0 || width <= 0) return '';
  const r = Math.min(4, width / 2, height);
  const base = y + height;
  return [
    `M${x},${base}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${x + width - r}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `V${base}`,
    'Z',
  ].join('');
}

/** An id usable in `url(#…)`: React's ids carry characters that would need escaping. */
export const svgId = (reactId: string, suffix: string) =>
  `${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}-${suffix}`;

/** Room on the left for the axis's labels. */
export const GUTTER = 56;
/** The narrowest a month gets; past it, the chart scrolls sideways. */
const MIN_SLOT = 30;

/** How wide each month is, and the whole chart, to fill `available` pixels. */
export function slotsFor(available: number, months: number) {
  const slot = Math.max(MIN_SLOT, (available - GUTTER) / Math.max(months, 1));
  return {
    slot,
    width: GUTTER + slot * months,
    center: (i: number) => GUTTER + slot * i + slot / 2,
  };
}
