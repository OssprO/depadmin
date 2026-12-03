// In-memory wiring for the shifts use case specs. Excluded from the build.
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { FakeMonthLedger } from '../../../../test/support/month-ledger.js';
import {
  type Actor,
  ConflictError,
  type LocalDate,
  UnitNumber,
  type YearMonth,
  YearMonthRange,
} from '../../../shared-kernel/index.js';
import {
  ChargeShiftSkipPenalties,
  GetShiftSkipPenalties,
  WithdrawShiftSkipPenalties,
} from '../../billing/application/index.js';
import { InMemoryChargeRepository } from '../../billing/application/testing.js';
import { initialRates } from '../../settings/application/testing.js';
import { ListUnits } from '../../units/application/index.js';
import { buildingWith } from '../../units/application/testing.js';
import {
  ShiftDelegation,
  type ShiftDelegationRepository,
  TemporaryDelegation,
  type TemporaryDelegationRepository,
} from '../domain/index.js';
import { CancelDelegation } from './cancel-delegation.js';
import { DelegateShift } from './delegate-shift.js';
import { GetShiftCalendar } from './get-shift-calendar.js';
import { LoadShiftCalendar } from './shift-calendar.js';
import { GetShiftSchedule } from './shift-schedule.js';

export class InMemoryShiftDelegationRepository implements ShiftDelegationRepository {
  readonly rows = new Map<string, ShiftDelegation>();

  findById(id: string): Promise<ShiftDelegation | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? copy(row) : null);
  }

  findOverlapping(from: YearMonth, to: YearMonth): Promise<ShiftDelegation[]> {
    const range = YearMonthRange.between(from, to);
    return Promise.resolve(
      [...this.rows.values()].filter((d) => d.months.overlaps(range)).map(copy),
    );
  }

  save(delegation: ShiftDelegation): Promise<void> {
    this.rows.set(delegation.id, copy(delegation));
    return Promise.resolve();
  }
}

const copy = (d: ShiftDelegation) =>
  ShiftDelegation.create({
    id: d.id,
    months: d.months,
    originalUnit: d.originalUnit,
    delegateUnit: d.delegateUnit,
    reason: d.reason,
    cancelled: !d.isActive,
  });

/** Kept as copies, like a database; the partial unique index is checked on save. */
export class InMemoryTemporaryDelegationRepository implements TemporaryDelegationRepository {
  readonly rows = new Map<string, TemporaryDelegation>();

  lockById(id: string): Promise<TemporaryDelegation | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? copyTemporary(row) : null);
  }

  ofPeriod(period: YearMonth): Promise<TemporaryDelegation[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((d) => d.period.equals(period))
        .sort((a, b) => b.requestedAt.epochMillis - a.requestedAt.epochMillis)
        .map(copyTemporary),
    );
  }

  acceptedBetween(from: LocalDate, to: LocalDate): Promise<TemporaryDelegation[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter(
          (d) =>
            d.status === 'ACCEPTED' && !d.startsOn.isAfter(to) && !d.lastCoveredDay.isBefore(from),
        )
        .map(copyTemporary),
    );
  }

  save(delegation: TemporaryDelegation): Promise<void> {
    const open = (d: TemporaryDelegation) => d.status === 'PENDING' || d.status === 'ACCEPTED';
    const clash = [...this.rows.values()].some(
      (d) => d.id !== delegation.id && d.period.equals(delegation.period) && open(d),
    );
    if (open(delegation) && clash) {
      return Promise.reject(new ConflictError('TEMPORARY_DELEGATION_EXISTS', 'Period taken'));
    }
    this.rows.set(delegation.id, copyTemporary(delegation));
    return Promise.resolve();
  }
}

const copyTemporary = (d: TemporaryDelegation) =>
  TemporaryDelegation.restore({
    id: d.id,
    period: d.period,
    administratorUnit: d.administratorUnit,
    delegateUnit: d.delegateUnit,
    requestedBy: d.requestedBy,
    requestedAt: d.requestedAt,
    startsOn: d.startsOn,
    endsOn: d.endsOn,
    lastDay: d.lastDay,
    status: d.status,
    respondedAt: d.respondedAt,
    acceptedOn: d.acceptedOn,
    endedAt: d.endedAt,
    endedBy: d.endedBy,
  });

export const u = (n: number) => UnitNumber.of(n);
export const admin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };
export const owner = (unit: number): Actor => ({
  role: 'OWNER',
  userId: `u-${unit}`,
  unit: u(unit),
});

/** The shifts use cases wired to in-memory adapters, on the given day. */
export function shiftsFixture(today: string, inactive: Record<number, YearMonthRange> = {}) {
  const clock = FixedClock.on(today);
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const delegations = new InMemoryShiftDelegationRepository();
  const charges = new InMemoryChargeRepository();
  const units = buildingWith(inactive);
  const rates = initialRates();
  const temporary = new InMemoryTemporaryDelegationRepository();
  const calendars = new LoadShiftCalendar(delegations, new ListUnits(units), temporary);
  const months = new FakeMonthLedger();
  const penalties = new GetShiftSkipPenalties(charges);
  return {
    clock,
    unitOfWork,
    months,
    audit,
    delegations,
    temporary,
    units,
    charges,
    calendars,
    calendar: new GetShiftCalendar(calendars, clock, months, penalties),
    schedule: new GetShiftSchedule(calendars, penalties, clock),
    delegate: new DelegateShift(
      delegations,
      unitOfWork,
      audit,
      clock,
      months,
      calendars,
      new ChargeShiftSkipPenalties(charges, unitOfWork, audit, rates),
    ),
    cancel: new CancelDelegation(
      delegations,
      unitOfWork,
      audit,
      clock,
      months,
      calendars,
      new WithdrawShiftSkipPenalties(charges, unitOfWork, audit),
    ),
  };
}
