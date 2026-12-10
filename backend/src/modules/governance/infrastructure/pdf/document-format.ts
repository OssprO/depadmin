import type { DocumentInline } from '@depadmin/shared';
import type { Instant, LocalDate, Money } from '../../../../shared-kernel/index.js';
import { BUILDING_TIME_ZONE } from '../../../../platform/clock/system-clock.js';
import type { DocumentKind } from '../../domain/index.js';
import type { ParameterValues } from '../../application/index.js';

// The text of a document's PDF. The standard PDF fonts draw only WinAnsi (Windows-1252):
// what they cannot draw is swapped for a near equivalent, or «?», so nothing goes missing.

export const DOCUMENT_TITLES: Record<DocumentKind, string> = {
  HOUSE_RULES: 'Reglamento interno',
  AGREEMENTS: 'Ley de acuerdos',
};

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** The characters Windows-1252 places in 0x80–0x9F; the rest of it is Latin-1. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const SWAPS: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '⇒': '=>',
  '−': '-',
  '≤': '<=',
  '≥': '>=',
  '✓': 'v',
  '✔': 'v',
  ' ': ' ',
};

const drawable = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(char)
  );
};

/** The text as the standard fonts can draw it. */
export function printable(text: string): string {
  // Composed first, so an accent typed apart («e» and «´») is one drawable «é»; then each code
  // point, the unit the fonts draw.
  return Array.from(
    text.normalize('NFC'),
    (char) => SWAPS[char] ?? (drawable(char) ? char : '?'),
  ).join('');
}

const currency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  currencyDisplay: 'narrowSymbol',
});

const money = (value: Money): string => currency.format(value.centavos / 100);

/** A run of text with its parameters filled in: «$700.00», or «(sin definir)» before the rates. */
export function filled(content: readonly DocumentInline[], values: ParameterValues): string {
  return printable(
    content
      .map((part) => {
        if (part.kind === 'text') return part.text;
        const value = values[part.name];
        return value ? money(value) : '(sin definir)';
      })
      .join(''),
  );
}

/** "14 de enero de 2023". */
export const longDate = (date: LocalDate): string =>
  `${date.day} de ${MONTHS[date.month - 1] ?? ''} de ${date.year}`;

/** "1 de diciembre de 2026, 12:05" in the building's time zone. */
export function timestamp(instant: Instant): string {
  const parts = new Intl.DateTimeFormat('es-MX', {
    timeZone: BUILDING_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant.epochMillis));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const month = MONTHS[Number(part('month')) - 1] ?? '';
  return `${part('day')} de ${month} de ${part('year')}, ${part('hour')}:${part('minute')}`;
}
