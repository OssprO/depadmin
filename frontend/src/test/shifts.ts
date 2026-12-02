import type { CurrentShiftResponse, ShiftDelegation, ShiftMonth } from '@depadmin/shared';

import { addMonths } from '@/lib/format';

// Calendar fixtures, as the API computes them: 501 holds Aug–Sep 2026, 502 Oct–Nov, 401
// Dec–Jan, and so on in the building's order, two months each.

const ORDER: readonly ShiftMonth['scheduledUnit'][] = [
  501, 502, 401, 402, 301, 302, 201, 202, 101, 102,
];
const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
const ANCHOR = index('2026-08');

/** The period a month belongs to, and its depto. */
export function periodOf(month: string): [string, string, ShiftMonth['scheduledUnit']] {
  const shifts = Math.floor((index(month) - ANCHOR) / 2);
  const start = addMonths('2026-08', shifts * 2);
  const position = ((shifts % ORDER.length) + ORDER.length) % ORDER.length;
  return [start, addMonths(start, 1), ORDER[position]!];
}

/** Each month from `from` to `to`, both included. */
export function monthsBetween(from: string, to: string): string[] {
  return Array.from({ length: index(to) - index(from) + 1 }, (_, i) => addMonths(from, i));
}

export function shiftMonth(month: string, overrides: Partial<ShiftMonth> = {}): ShiftMonth {
  const [start, end, scheduledUnit] = periodOf(month);
  const delegation = overrides.delegation ?? null;
  return {
    month,
    period: { start, end },
    scheduledUnit,
    scheduledUnitActive: true,
    delegation,
    responsibleUnits: delegation ? [scheduledUnit, delegation.delegateUnit] : [scheduledUnit],
    canDelegate: false,
    canCancel: false,
    skipPenalty: null,
    ...overrides,
  };
}

export const skip502: ShiftDelegation = {
  id: '3f0c9a52-8b7e-4d1a-9c2b-5e6f7a8b9c0d',
  from: '2026-10',
  to: '2026-11',
  originalUnit: 502,
  delegateUnit: 501,
  reason: 'SKIPPED_SHIFT',
};

export function currentShift(overrides: Partial<CurrentShiftResponse> = {}): CurrentShiftResponse {
  return {
    today: '2026-10-02',
    current: shiftMonth('2026-10'),
    next: shiftMonth('2026-12'),
    inactiveUnits: [],
    rotationStart: '2026-08',
    ...overrides,
  };
}
