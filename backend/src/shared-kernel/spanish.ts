import type { LocalDate } from './local-date.js';
import type { Money } from './money.js';
import type { YearMonth } from './year-month.js';

// How the emails write dates, months and amounts: in Spanish, the app's language. The
// screens have their own (the frontend's `lib/format.ts`), and the PDF its own style.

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

/** «diciembre». */
export const monthName = (month: YearMonth): string => MONTHS[month.month - 1]!;

/** «diciembre de 2026». */
export const monthAndYear = (month: YearMonth): string => `${monthName(month)} de ${month.year}`;

/** «30 de noviembre de 2026». */
export const longDate = (date: LocalDate): string =>
  `${date.day} de ${monthName(date.yearMonth)} de ${date.year}`;

/** «a», «a y b», «a, b y c». */
export function listOf(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

/** «noviembre de 2026», «octubre y noviembre de 2026», «diciembre de 2026 y enero de 2027». */
export function monthsText(months: readonly YearMonth[]): string {
  const year = months[0]?.year;
  if (months.every((month) => month.year === year)) {
    return `${listOf(months.map(monthName))} de ${year}`;
  }
  return listOf(months.map(monthAndYear));
}

/** «Noviembre de 2026». */
export const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const whole = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2 });

/** 140000 centavos → «$1,400»; 60050 → «$600.50». */
export function pesos(amount: Money): string {
  const { centavos } = amount;
  const format = centavos % 100 === 0 ? whole : cents;
  return `${centavos < 0 ? '-' : ''}$${format.format(Math.abs(centavos) / 100)}`;
}
