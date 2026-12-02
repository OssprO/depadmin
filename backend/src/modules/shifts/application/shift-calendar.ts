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
  ) {}

  /** Loads what is needed to answer for `from`..`to` (and the months that follow). */
  async execute(from: YearMonth, to: YearMonth = from): Promise<ShiftCalendar> {
    const [delegations, units] = await Promise.all([
      this.delegations.findOverlapping(from.previous(), to.plus(LOOKAHEAD_MONTHS)),
      this.units.execute(),
    ]);
    return new ShiftCalendar(this.scheduler, delegations, new UnitStatuses(units));
  }

  responsibilityFor(month: YearMonth): Promise<ShiftResponsibility> {
    return this.execute(month);
  }
}
