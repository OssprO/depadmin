import type {
  ActivityEvent,
  DelegationReason,
  ShiftDelegation,
  ShiftMonth,
} from '@depadmin/shared';
import {
  formatFullDate,
  formatMoney,
  formatMonth,
  formatMonthName,
  formatMonthRange,
  formatWeek,
} from '@/lib/format';

export const REASONS: Record<DelegationReason, string> = {
  SKIPPED_SHIFT: 'No toma el turno (paga multa)',
  INACTIVE_UNIT: 'Depto inactivo',
  OTHER: 'Otro acuerdo',
};

/** e.g. "Depto 501 cubre a Depto 502 (no tomó el turno)". */
export function describeDelegation(delegation: ShiftDelegation): string {
  const why: Record<DelegationReason, string> = {
    SKIPPED_SHIFT: 'no tomó el turno',
    INACTIVE_UNIT: 'depto inactivo',
    OTHER: 'otro acuerdo',
  };
  return `Depto ${delegation.delegateUnit} cubre a Depto ${delegation.originalUnit} (${why[delegation.reason]})`;
}

/**
 * Who administers a month: the depto a delegation names, or else the scheduled one, while
 * active. A depto that skipped its shift may still act on it, but it does not hold it (as
 * the reminders see it, ADR-0035).
 */
export function administratorsOf(month: ShiftMonth): number[] {
  const delegate = month.delegation?.delegateUnit;
  return delegate !== undefined && month.responsibleUnits.includes(delegate)
    ? [delegate]
    : month.responsibleUnits;
}

/** "octubre y noviembre 2027", or "diciembre 2026 y enero 2027" across years. */
export function formatShiftMonths(start: string, end: string): string {
  if (start === end) return formatMonth(start);
  if (start.slice(0, 4) === end.slice(0, 4))
    return `${formatMonthName(start)} y ${formatMonth(end)}`;
  return `${formatMonth(start)} y ${formatMonth(end)}`;
}

/** "Depto 501", "Deptos 502 y 501". */
export function deptos(units: readonly number[]): string {
  if (units.length === 1) return `Depto ${units[0]}`;
  return `Deptos ${units.slice(0, -1).join(', ')} y ${units.at(-1)}`;
}

/** "agosto", "agosto y septiembre", "agosto, septiembre y octubre". */
function listed(words: readonly string[]): string {
  return words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} y ${words.at(-1)}`;
}

/** The skip penalties of a period's months: "$1,000.00 (2 meses de $500.00)". */
export function describePenalties(amounts: readonly number[]): string {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const same = amounts.every((amount) => amount === amounts[0]);
  if (amounts.length === 1 || !same) return formatMoney(total);
  return `${formatMoney(total)} (${amounts.length} meses de ${formatMoney(amounts[0]!)})`;
}

const GARBAGE: Record<'PAID' | 'PENDING' | 'UPCOMING', string> = {
  PAID: 'pagada',
  PENDING: 'por confirmar',
  UPCOMING: 'por pagar',
};

/** One event of the activity calendar, as a sentence. */
export function describeEvent(event: ActivityEvent): string {
  switch (event.kind) {
    case 'SHIFT_START': {
      const { period, scheduledUnit, administrators } = event;
      const who =
        administrators.length === 0
          ? ': sin responsable todavía'
          : administrators.includes(scheduledUnit)
            ? ''
            : `; lo cubre ${deptos(administrators)}`;
      return `Empieza el turno de Depto ${scheduledUnit} (${formatMonthRange(period.start, period.end)})${who}`;
    }
    case 'HANDOVER':
      return `Entrega de ${deptos(event.units)}: hasta el ${formatFullDate(event.lastDay).replace(/ de \d{4}$/, '')}`;
    case 'CLOSE_DEADLINE': {
      const months = event.months.map(
        ({ month, closed }) => `${formatMonthName(month)}${closed ? ' (cerrado)' : ''}`,
      );
      return `Último día de ${deptos(event.units)} para cerrar ${listed(months)}`;
    }
    case 'GARBAGE':
      return `Basura: semana del ${formatWeek(event.week)}, ${GARBAGE[event.status]}`;
    case 'CLEANING':
      return event.visits === 1 ? 'Limpieza' : `Limpieza (${event.visits} visitas)`;
  }
}
