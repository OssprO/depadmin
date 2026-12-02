import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  type Instant,
  type LocalDate,
  type Money,
  type UnitNumber,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import { GetShiftSkipPenalties } from '../../billing/application/index.js';
import type { ShiftAssignment } from '../domain/index.js';
import { assertCalendarRange } from './get-shift-calendar.js';
import { LoadShiftCalendar } from './shift-calendar.js';
import { skipPenaltiesOf } from './skip-penalties.js';

/** A month of the schedule: who answers for it, the penalty of a skip, and its deadline. */
export interface ScheduleMonth extends ShiftAssignment {
  /** Who administers it (`ShiftCalendar.administratorsOf`); empty while nobody covers it. */
  readonly administrators: readonly UnitNumber[];
  /** What the scheduled depto was charged for skipping it, if it did. */
  readonly skipPenalty: Money | null;
  /** The last day an owner can close it; null when nobody answers for it. */
  readonly closeBy: LocalDate | null;
}

/** A scheduled period, with its months inside the range asked for. */
export interface SchedulePeriod {
  readonly start: YearMonth;
  readonly end: YearMonth;
  readonly scheduledUnit: UnitNumber;
  readonly months: readonly ScheduleMonth[];
}

/** The shifts of a range of months, period by period, for the PDF (phase 29). */
export interface ShiftSchedule {
  readonly from: YearMonth;
  readonly to: YearMonth;
  readonly periods: readonly SchedulePeriod[];
  readonly generatedAt: Instant;
}

/**
 * The shift schedule of a range, with its delegations, skip penalties, inactive deptos and
 * the day each month must be closed by. Everyone may read it, like the calendar.
 */
@Injectable()
export class GetShiftSchedule {
  constructor(
    private readonly calendars: LoadShiftCalendar,
    private readonly penalties: GetShiftSkipPenalties,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(from: YearMonth, to: YearMonth): Promise<ShiftSchedule> {
    assertCalendarRange(from, to);
    const calendar = await this.calendars.execute(from, to);
    const assignments = from.through(to).map((month) => calendar.assignmentFor(month));
    const penalties = await skipPenaltiesOf(this.penalties, assignments);

    const periods: {
      start: YearMonth;
      end: YearMonth;
      scheduledUnit: UnitNumber;
      months: ScheduleMonth[];
    }[] = [];
    for (const assignment of assignments) {
      const { month, period } = assignment;
      const scheduled: ScheduleMonth = {
        ...assignment,
        administrators: calendar.administratorsOf(month),
        skipPenalty: penalties.get(String(month)) ?? null,
        closeBy: calendar.closeBy(month),
      };
      const last = periods.at(-1);
      if (last?.start.equals(period.start)) last.months.push(scheduled);
      else {
        periods.push({
          start: period.start,
          end: period.end,
          scheduledUnit: period.unit,
          months: [scheduled],
        });
      }
    }
    return { from, to, periods, generatedAt: this.clock.now() };
  }
}
