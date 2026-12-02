import { MAX_SUMMARY_MONTHS } from '@depadmin/shared';
import { addMonths } from '@/lib/format';

/** The period a summary covers, as the address keeps it: `?from=2026-01&to=2026-12`. */
export interface Period {
  readonly from: string;
  readonly to: string;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A year, January to December. */
export const yearPeriod = (year: number): Period => ({ from: `${year}-01`, to: `${year}-12` });

/** How many months the period covers, both ends included; 0 when backwards or malformed. */
export function monthsIn({ from, to }: Period): number {
  if (!MONTH.test(from) || !MONTH.test(to)) return 0;
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
  return Math.max(0, index(to) - index(from) + 1);
}

export const isValidPeriod = (period: Period) => {
  const months = monthsIn(period);
  return months >= 1 && months <= MAX_SUMMARY_MONTHS;
};

/** The address's period, or this year's by default. */
export function periodFrom(search: Record<string, unknown>, thisMonth: string): Period {
  const from = typeof search['from'] === 'string' ? search['from'] : '';
  const to = typeof search['to'] === 'string' ? search['to'] : '';
  if (MONTH.test(from) && MONTH.test(to)) return { from, to };
  return yearPeriod(Number(thisMonth.slice(0, 4)));
}

/** The twelve months up to this one. */
export const lastTwelve = (thisMonth: string): Period => ({
  from: addMonths(thisMonth, -11),
  to: thisMonth,
});
