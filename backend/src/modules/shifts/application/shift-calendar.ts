import { Inject, Injectable } from '@nestjs/common';
import {
  LocalDate,
  type ShiftResponsibility,
  type ShiftRoster,
  type UnitNumber,
  WRITE_GRACE_DAYS,
  WriteAccessPolicy,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import { ListUnits, UnitStatuses } from '../../units/application/index.js';
import {
  SHIFT_DELEGATION_REPOSITORY,
  type ShiftAssignment,
  type ShiftDelegation,
  type ShiftDelegationRepository,
  ShiftRotation,
  ShiftScheduler,
  TEMPORARY_DELEGATION_REPOSITORY,
  type TemporaryDelegation,
  type TemporaryDelegationRepository,
} from '../domain/index.js';

/** Months loaded past the requested range, so a write window can be followed to its end. */
const LOOKAHEAD_MONTHS = 24;

const policy = new WriteAccessPolicy();

/** The deptos whose responsibility ends with a month, and the last day of their handover. */
export interface Handover {
  readonly units: readonly UnitNumber[];
  readonly lastDay: LocalDate;
}

/**
 * The shift calendar with the delegations and depto statuses of a range of months loaded.
 * It is also how other modules learn who answers for a month (`ShiftResponsibility`), which
 * `WriteAccessPolicy` needs.
 */
export class ShiftCalendar implements ShiftResponsibility {
  constructor(
    readonly scheduler: ShiftScheduler,
    readonly delegations: readonly ShiftDelegation[],
    readonly units: UnitStatuses,
    /** The accepted temporary delegations of the range (ADR-0045). */
    readonly temporaryDelegations: readonly TemporaryDelegation[] = [],
  ) {}

  /** The first month with a shift: the rotation's anchor. */
  get rotationStart(): YearMonth {
    return this.scheduler.firstMonth;
  }

  assignmentFor(month: YearMonth): ShiftAssignment {
    return this.scheduler.assignmentFor(month, this.delegations, this.units);
  }

  isResponsible(unit: UnitNumber, month: YearMonth): boolean {
    return this.assignmentFor(month).responsibleUnits.includes(unit);
  }

  /**
   * The temporary delegation in force on `date`, if any (ADR-0045): accepted, within its
   * days, its administrator still answering for the month and its delegate still active.
   * A delegate whose depto became inactive stops counting, as a delegate of a shift does.
   */
  temporaryCoverOn(date: LocalDate): TemporaryDelegation | null {
    const month = date.yearMonth;
    return (
      this.temporaryDelegations.find(
        (cover) =>
          cover.coversOn(date) &&
          this.units.isActive(cover.delegateUnit, month) &&
          this.isResponsible(cover.administratorUnit, month),
      ) ?? null
    );
  }

  coveredBy(unit: UnitNumber, date: LocalDate): UnitNumber | null {
    const cover = this.temporaryCoverOn(date);
    return cover?.delegateUnit === unit ? cover.administratorUnit : null;
  }

  /**
   * The last day the depto administers the period that holds `month`: the period's end, or
   * earlier if its responsibility stops before (a delegation of part of it). A temporary
   * delegation never goes past it (question 9).
   */
  lastDayAdministered(unit: UnitNumber, month: YearMonth): LocalDate {
    const { period } = this.assignmentFor(month);
    let last = month;
    while (last.isBefore(period.end) && this.isResponsible(unit, last.next())) last = last.next();
    return LocalDate.lastOf(last);
  }

  /**
   * Who administers the month: the depto a delegation names, while active; otherwise the
   * responsible ones. A depto that skipped its shift may still act on it, but it does not
   * hold it (as the reminders see it, ADR-0035).
   */
  administratorsOf(month: YearMonth): UnitNumber[] {
    const { delegation, responsibleUnits } = this.assignmentFor(month);
    const delegate = delegation?.delegateUnit;
    return delegate && responsibleUnits.includes(delegate) ? [delegate] : [...responsibleUnits];
  }

  /**
   * The last day an owner can close the month: the end of the latest write window among the
   * deptos that answer for it, which already follows a delegation (ADR-0040). Both months of
   * a shift share it: 502 closes October and November by 5 December. Null when nobody
   * answers for it, which leaves it to the superadmin.
   */
  closeBy(month: YearMonth): LocalDate | null {
    const ends = this.assignmentFor(month).responsibleUnits.flatMap((unit) => {
      const window = policy.windowFor(unit, month, this);
      return window ? [window.to] : [];
    });
    return ends.reduce<LocalDate | null>(
      (latest, end) => (latest && !end.isAfter(latest) ? latest : end),
      null,
    );
  }

  /**
   * The handover that opens the month: the deptos that answered for the month before and do
   * not answer for this one keep acting on theirs until `WRITE_GRACE_DAYS` days in. Null
   * when nobody leaves (the same depto goes on, or nobody answered before).
   */
  handoverInto(month: YearMonth): Handover | null {
    const staying = this.assignmentFor(month).responsibleUnits;
    const leaving = this.assignmentFor(month.previous()).responsibleUnits.filter(
      (unit) => !staying.includes(unit),
    );
    if (leaving.length === 0) return null;
    return { units: leaving, lastDay: LocalDate.firstOf(month).plusDays(WRITE_GRACE_DAYS - 1) };
  }
}

/** Also the `SHIFT_ROSTER` port, for the modules below this one. */
@Injectable()
export class LoadShiftCalendar implements ShiftRoster {
  private readonly scheduler = new ShiftScheduler(new ShiftRotation());

  constructor(
    @Inject(SHIFT_DELEGATION_REPOSITORY) private readonly delegations: ShiftDelegationRepository,
    private readonly units: ListUnits,
    @Inject(TEMPORARY_DELEGATION_REPOSITORY)
    private readonly temporary: TemporaryDelegationRepository,
  ) {}

  /** Loads what is needed to answer for `from`..`to` (and the months that follow). */
  async execute(from: YearMonth, to: YearMonth = from): Promise<ShiftCalendar> {
    const [delegations, units, temporary] = await Promise.all([
      this.delegations.findOverlapping(from.previous(), to.plus(LOOKAHEAD_MONTHS)),
      this.units.execute(),
      this.temporary.acceptedBetween(
        LocalDate.firstOf(from.previous()),
        LocalDate.lastOf(to.plus(LOOKAHEAD_MONTHS)),
      ),
    ]);
    return new ShiftCalendar(this.scheduler, delegations, new UnitStatuses(units), temporary);
  }

  responsibilityFor(month: YearMonth): Promise<ShiftResponsibility> {
    return this.execute(month);
  }
}
