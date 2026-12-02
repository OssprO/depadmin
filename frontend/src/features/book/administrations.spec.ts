import type { ShiftMonth, UnitNumberValue } from '@depadmin/shared';
import { describe, expect, it } from 'vitest';
import { administrationsOf } from './administrations';

/** A month of the calendar: whose shift it is, and who covers it if anyone does. */
function shiftMonth(
  month: string,
  scheduledUnit: UnitNumberValue,
  cover: { delegateUnit?: UnitNumberValue; inactive?: boolean } = {},
): ShiftMonth {
  const inactive = cover.inactive ?? false;
  return {
    month,
    period: { start: month, end: month },
    scheduledUnit,
    scheduledUnitActive: !inactive,
    delegation: cover.delegateUnit
      ? {
          id: '7d0c3b1e-2f4a-4b5c-8d6e-9f0a1b2c3d4e',
          from: month,
          to: month,
          originalUnit: scheduledUnit,
          delegateUnit: cover.delegateUnit,
          reason: inactive ? 'INACTIVE_UNIT' : 'SKIPPED_SHIFT',
        }
      : null,
    responsibleUnits: [
      ...(inactive ? [] : [scheduledUnit]),
      ...(cover.delegateUnit ? [cover.delegateUnit] : []),
    ],
    canDelegate: false,
    canCancel: false,
    skipPenalty: null,
  };
}

const opened = (...months: string[]) => new Set(months);

describe('administrationsOf', () => {
  it('joins a shift covered by delegation to the delegate’s own, newest first', () => {
    // 501 held August and September, and covered 502's October and November.
    const calendar = [
      shiftMonth('2026-08', 501),
      shiftMonth('2026-09', 501),
      shiftMonth('2026-10', 502, { delegateUnit: 501 }),
      shiftMonth('2026-11', 502, { delegateUnit: 501 }),
      shiftMonth('2026-12', 401),
    ];
    const months = opened('2026-08', '2026-09', '2026-10', '2026-11', '2026-12');

    expect(administrationsOf(calendar, months, '2026-12')).toEqual([
      { unit: 401, from: '2026-12', to: '2026-12', ongoing: true },
      { unit: 501, from: '2026-08', to: '2026-11', ongoing: false },
    ]);
  });

  it('counts only opened months, and nobody while an inactive depto has no cover', () => {
    const calendar = [
      shiftMonth('2027-02', 301),
      shiftMonth('2027-03', 301),
      shiftMonth('2027-04', 302, { inactive: true }),
      shiftMonth('2027-05', 302, { inactive: true }),
      shiftMonth('2027-06', 201, { inactive: true, delegateUnit: 202 }),
      shiftMonth('2027-07', 201, { inactive: true, delegateUnit: 202 }),
      shiftMonth('2027-08', 202),
    ];
    const months = opened('2027-03', '2027-04', '2027-05', '2027-06', '2027-07');

    expect(administrationsOf(calendar, months, '2027-08')).toEqual([
      { unit: 202, from: '2027-06', to: '2027-07', ongoing: false },
      { unit: 301, from: '2027-03', to: '2027-03', ongoing: false },
    ]);
  });
});
