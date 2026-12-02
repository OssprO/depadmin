import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  LocalDate,
  type UnitNumber,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import {
  type GarbageWeek,
  ReadCashbook,
  weeksWithinBooks,
} from '../../cashbook/application/index.js';
import {
  LoadShiftCalendar,
  type ShiftCalendar,
  type ShiftPeriod,
} from '../../shifts/application/index.js';
import { REPORT_REPOSITORY, type ReportLedger, type ReportRepository } from '../domain/index.js';

/**
 * How far back a month's deadline can come from. A write window ends five days after its
 * streak does, and a streak is a shift plus, at most, the ones it covers: a year is plenty.
 */
const DEADLINE_LOOKBACK_MONTHS = 12;

/** What happens in the building on a day (phase 29). */
export type ActivityEvent =
  | {
      readonly kind: 'SHIFT_START';
      readonly period: ShiftPeriod;
      readonly administrators: readonly UnitNumber[];
    }
  | {
      readonly kind: 'HANDOVER';
      readonly units: readonly UnitNumber[];
      readonly lastDay: LocalDate;
    }
  | {
      readonly kind: 'CLOSE_DEADLINE';
      readonly months: readonly { readonly month: YearMonth; readonly closed: boolean }[];
      readonly units: readonly UnitNumber[];
    }
  | { readonly kind: 'GARBAGE'; readonly week: LocalDate; readonly status: GarbageWeek['status'] }
  | { readonly kind: 'CLEANING'; readonly visits: number };

export interface ActivityDay {
  readonly date: LocalDate;
  readonly events: readonly ActivityEvent[];
}

export interface ActivityCalendar {
  readonly month: YearMonth;
  readonly today: LocalDate;
  /** Every day of the month, in order. */
  readonly days: readonly ActivityDay[];
}

/** The order a day lists its events in. */
const ORDER: readonly ActivityEvent['kind'][] = [
  'SHIFT_START',
  'HANDOVER',
  'CLOSE_DEADLINE',
  'GARBAGE',
  'CLEANING',
];

/**
 * A month as a grid of days, with what happens in the building on each (phase 29): the
 * first day of a shift and its handover, the last day to close each month, the garbage
 * paydays with their week paid or not, and the cleaning visits recorded. Computed from the
 * shift calendar and the books, never stored, and read by everyone: it has no actions. What
 * the books do not know (which days the garbage truck or the cleaner come) it does not show.
 */
@Injectable()
export class GetActivityCalendar {
  constructor(
    @Inject(REPORT_REPOSITORY) private readonly reports: ReportRepository,
    private readonly calendars: LoadShiftCalendar,
    private readonly cashbook: ReadCashbook,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(month: YearMonth): Promise<ActivityCalendar> {
    const today = this.clock.today();
    const [calendar, ledger] = await Promise.all([
      this.calendars.execute(month.plus(-DEADLINE_LOOKBACK_MONTHS), month),
      this.reports.loadLedger(),
    ]);
    const events = new Map<string, ActivityEvent[]>();
    const add = (date: LocalDate, event: ActivityEvent) =>
      events.set(String(date), [...(events.get(String(date)) ?? []), event]);

    for (const [date, event] of shiftEvents(calendar, month)) add(date, event);
    if (ledger) {
      for (const [date, event] of deadlines(calendar, ledger, month)) add(date, event);
      for (const [date, event] of await this.bookEvents(ledger, month, today)) add(date, event);
    }

    const first = LocalDate.firstOf(month);
    return {
      month,
      today,
      days: Array.from({ length: month.daysInMonth }, (_, index) => {
        const date = first.plusDays(index);
        const day = events.get(String(date)) ?? [];
        return {
          date,
          events: [...day].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)),
        };
      }),
    };
  }

  /**
   * The garbage paydays and the cleaning visits, once the books have started. A month of
   * the history lists only the weeks it paid, as its paper did.
   */
  private async bookEvents(
    ledger: ReportLedger,
    month: YearMonth,
    today: LocalDate,
  ): Promise<[LocalDate, ActivityEvent][]> {
    if (month.isBefore(ledger.start.month)) return [];
    const [weeks, rows] = await Promise.all([
      this.cashbook.garbageWeeks(month, today),
      this.cashbook.between(month, month),
    ]);
    const garbage = weeksWithinBooks(weeks, ledger.start.month)
      .filter(({ status }) => !ledger.isHistory(month) || status === 'PAID')
      .map(({ week, payday, status }): [LocalDate, ActivityEvent] => [
        payday,
        { kind: 'GARBAGE', week, status },
      ]);
    const visits = new Map<string, { date: LocalDate; visits: number }>();
    for (const row of rows.filter(({ category }) => category === 'CLEANING')) {
      const day = visits.get(String(row.date)) ?? { date: row.date, visits: 0 };
      visits.set(String(row.date), { ...day, visits: day.visits + 1 });
    }
    const cleaning = [...visits.values()].map(
      ({ date, visits: count }): [LocalDate, ActivityEvent] => [
        date,
        { kind: 'CLEANING', visits: count },
      ],
    );
    return [...garbage, ...cleaning];
  }
}

/** The first day of the month's period, if it starts in it, and the handover's days. */
function shiftEvents(calendar: ShiftCalendar, month: YearMonth): [LocalDate, ActivityEvent][] {
  const first = LocalDate.firstOf(month);
  const events: [LocalDate, ActivityEvent][] = [];
  const { period, beforeRotation } = calendar.assignmentFor(month);
  if (!beforeRotation && period.start.equals(month)) {
    events.push([
      first,
      { kind: 'SHIFT_START', period, administrators: calendar.administratorsOf(month) },
    ]);
  }
  const handover = calendar.handoverInto(month);
  if (handover) {
    for (let day = first; !day.isAfter(handover.lastDay); day = day.plusDays(1)) {
      events.push([day, { kind: 'HANDOVER', ...handover }]);
    }
  }
  return events;
}

/**
 * The months whose last day to be closed falls in this one, grouped by that day, with who
 * closes them and whether they are closed already. Only the months the platform keeps:
 * from the cut-over (the history's are the superadmin's) and with someone answering.
 */
function deadlines(
  calendar: ShiftCalendar,
  ledger: ReportLedger,
  month: YearMonth,
): [LocalDate, ActivityEvent][] {
  const byDay = new Map<string, { date: LocalDate; months: YearMonth[]; units: UnitNumber[] }>();
  for (const candidate of month.plus(-DEADLINE_LOOKBACK_MONTHS).through(month.previous())) {
    if (candidate.isBefore(ledger.start.cutover)) continue;
    const date = calendar.closeBy(candidate);
    if (!date?.yearMonth.equals(month)) continue;
    const day = byDay.get(String(date)) ?? { date, months: [], units: [] };
    day.months.push(candidate);
    for (const unit of calendar.administratorsOf(candidate)) {
      if (!day.units.includes(unit)) day.units.push(unit);
    }
    byDay.set(String(date), day);
  }
  const closed = (candidate: YearMonth) =>
    ledger.reports.some((report) => report.month.equals(candidate) && report.status === 'CLOSED');
  return [...byDay.values()].map(({ date, months, units }) => [
    date,
    {
      kind: 'CLOSE_DEADLINE',
      months: months.map((candidate) => ({ month: candidate, closed: closed(candidate) })),
      units,
    },
  ]);
}
