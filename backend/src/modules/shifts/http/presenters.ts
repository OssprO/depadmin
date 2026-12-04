import type {
  CurrentShiftResponse,
  ShiftDelegation as ShiftDelegationResponse,
  ShiftMonth,
  TemporaryDelegationResponse,
  TemporaryDelegationState as TemporaryDelegationStateValue,
  UnitNumberValue,
} from '@depadmin/shared';
import type { UnitNumber } from '../../../shared-kernel/index.js';
import type {
  CalendarMonth,
  GetShiftCalendar,
  TemporaryDelegationView,
} from '../application/index.js';
import type { ShiftDelegation } from '../domain/index.js';

// Unit numbers are validated by the domain; the cast narrows them to the contract's literals.
const unit = (number: UnitNumber) => number.value as UnitNumberValue;

export function toDelegation(delegation: ShiftDelegation): ShiftDelegationResponse {
  const { from, to } = delegation.months;
  return {
    id: delegation.id,
    from: String(from),
    to: String(to ?? from),
    originalUnit: unit(delegation.originalUnit),
    delegateUnit: unit(delegation.delegateUnit),
    reason: delegation.reason,
  };
}

export function toShiftMonth(month: CalendarMonth): ShiftMonth {
  return {
    month: String(month.month),
    period: { start: String(month.period.start), end: String(month.period.end) },
    scheduledUnit: unit(month.scheduledUnit),
    scheduledUnitActive: month.scheduledUnitActive,
    delegation: month.delegation && toDelegation(month.delegation),
    responsibleUnits: month.responsibleUnits.map(unit),
    canDelegate: month.canDelegate,
    canCancel: month.canCancel,
    skipPenalty: month.skipPenalty?.centavos ?? null,
  };
}

export function toCurrentShift(
  current: Awaited<ReturnType<GetShiftCalendar['current']>>,
): CurrentShiftResponse {
  return {
    today: String(current.today),
    current: toShiftMonth(current.current),
    next: toShiftMonth(current.next),
    inactiveUnits: current.inactiveUnits.map(unit),
    rotationStart: String(current.rotationStart),
  };
}

export function toTemporaryDelegationResponse(
  view: TemporaryDelegationView,
): TemporaryDelegationResponse {
  const { current } = view;
  const delegation = current?.delegation;
  return {
    today: String(view.today),
    current:
      !current || !delegation
        ? null
        : {
            id: delegation.id,
            administratorUnit: unit(delegation.administratorUnit),
            delegateUnit: unit(delegation.delegateUnit),
            startsOn: String(delegation.startsOn),
            endsOn: delegation.endsOn && String(delegation.endsOn),
            lastDay: String(delegation.lastDay),
            coversFrom: delegation.firstCoveredDay && String(delegation.firstCoveredDay),
            // Only an open one is current: pending, scheduled or active.
            state: current.state as TemporaryDelegationStateValue,
            expiresAt: String(delegation.expiresAt),
            actions: { ...current.actions },
          },
    canRequest: view.canRequest,
    lastDay: view.lastDay && String(view.lastDay),
    candidates: view.candidates.map(unit),
  };
}
