import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { YearMonth, YearMonthRange } from '../../../shared-kernel/index.js';
import { expense, garbage, pesos } from '../../cashbook/domain/testing.js';
import { admin } from '../../shifts/application/testing.js';
import { delegation } from '../../shifts/domain/testing.js';
import type { ActivityCalendar, ActivityEvent } from './activity-calendar.js';
import { booksFixture } from './testing.js';

const m = (text: string) => YearMonth.parse(text);
const units = (list: readonly { value: number }[]) => list.map((unit) => unit.value).join('+');

/** "05: HANDOVER 502+501 until 2026-12-05 · CLOSE 2026-08✓ …", one line per day with events. */
function lines(calendar: ActivityCalendar): string[] {
  const text = (event: ActivityEvent): string => {
    switch (event.kind) {
      case 'SHIFT_START':
        return `START ${event.period.unit.value} ${event.period.start}..${event.period.end} by ${units(event.administrators) || 'nobody'}`;
      case 'HANDOVER':
        return `HANDOVER ${units(event.units)} until ${event.lastDay}`;
      case 'CLOSE_DEADLINE':
        return `CLOSE ${event.months.map((x) => `${x.month}${x.closed ? '✓' : ''}`).join(',')} by ${units(event.units)}`;
      case 'GARBAGE':
        return `GARBAGE ${event.week} ${event.status}`;
      case 'CLEANING':
        return `CLEANING ${event.visits}`;
    }
  };
  return calendar.days
    .filter(({ events }) => events.length > 0)
    .map(
      ({ date, events }) => `${String(date.day).padStart(2, '0')}: ${events.map(text).join(' · ')}`,
    );
}

/**
 * The books from August 2026, on 3 December: 502 skipped October and November, which 501
 * covered, and 402 is inactive in February and March 2027 with nobody covering it.
 */
async function handoverToFourOhOne() {
  const fx = booksFixture('2026-12-03', {
    402: YearMonthRange.between(m('2027-02'), m('2027-03')),
  });
  await fx.delegations.save(delegation('2026-10..2026-11', 502, 501));
  await fx.setStart.execute(admin, { month: m('2026-08'), openingBalance: pesos(5000) });
  await fx.open.execute(admin, m('2026-12'));
  for (const month of ['2026-08', '2026-09', '2026-10']) await fx.close.execute(admin, m(month));
  await fx.add.execute(admin, garbage('2026-12-02', '2026-11-30'));
  await fx.add.execute(admin, expense('2026-12-02', 'CLEANING', 270));
  return fx;
}

describe('GetActivityCalendar', () => {
  it('shows a handover: the new shift, the outgoing deptos, the deadline, garbage and cleaning', async () => {
    const fx = await handoverToFourOhOne();

    const december = await fx.activity.execute(m('2026-12'));

    expect(String(december.today)).toBe('2026-12-03');
    expect(december.days).toHaveLength(31);
    expect(lines(december)).toEqual([
      '01: START 401 2026-12..2027-01 by 401 · HANDOVER 502+501 until 2026-12-05',
      '02: HANDOVER 502+501 until 2026-12-05 · CLEANING 1',
      '03: HANDOVER 502+501 until 2026-12-05',
      '04: HANDOVER 502+501 until 2026-12-05',
      // 501 answered for August to November, so all four share the last day of its window.
      '05: HANDOVER 502+501 until 2026-12-05 · CLOSE 2026-08✓,2026-09✓,2026-10✓,2026-11 by 501 · GARBAGE 2026-11-30 PAID',
      '12: GARBAGE 2026-12-07 UPCOMING',
      '19: GARBAGE 2026-12-14 UPCOMING',
      '26: GARBAGE 2026-12-21 UPCOMING',
    ]);
  });

  it('shows a period nobody covers: no administrator, and no deadline for its months', async () => {
    const fx = await handoverToFourOhOne();

    expect(lines(await fx.activity.execute(m('2027-02'))).slice(0, 5)).toEqual([
      '01: START 402 2027-02..2027-03 by nobody · HANDOVER 401 until 2027-02-05',
      '02: HANDOVER 401 until 2027-02-05',
      '03: HANDOVER 401 until 2027-02-05',
      '04: HANDOVER 401 until 2027-02-05',
      '05: HANDOVER 401 until 2027-02-05 · CLOSE 2026-12,2027-01 by 401',
    ]);
    // Nobody leaves in April, and February and March have no owner to close them.
    expect(lines(await fx.activity.execute(m('2027-04'))).slice(0, 1)).toEqual([
      '01: START 301 2027-04..2027-05 by 301',
    ]);
  });

  it('shows only the shifts before the books start', async () => {
    const fx = booksFixture('2026-07-20');

    expect(lines(await fx.activity.execute(m('2026-08')))).toEqual([
      '01: START 501 2026-08..2026-09 by 501',
    ]);
    // Before the rotation there are no shifts at all.
    expect(lines(await fx.activity.execute(m('2026-06')))).toEqual([]);
  });

  it('lists only the garbage weeks paid in a month of the history', async () => {
    const fx = booksFixture('2026-08-10');
    await fx.startWithHistory.execute(admin, {
      month: m('2026-06'),
      openingBalance: pesos(1000),
      cutover: m('2026-08'),
    });
    await fx.add.execute(admin, garbage('2026-06-13', '2026-06-08'));

    expect(lines(await fx.activity.execute(m('2026-06')))).toEqual(['13: GARBAGE 2026-06-08 PAID']);
  });
});

describe('RenderShiftSchedule', () => {
  it('renders the schedule of a range, and refuses too long a one', async () => {
    const fx = await handoverToFourOhOne();

    await fx.schedulePdf.execute(m('2026-08'), m('2027-03'));
    const [schedule] = fx.renderer.schedules;
    expect(schedule?.periods.map((period) => period.scheduledUnit.value)).toEqual([
      501, 502, 401, 402,
    ]);
    await expect(fx.schedulePdf.execute(m('2026-08'), m('2029-08'))).rejects.toThrow(
      withCode('CALENDAR_RANGE_INVALID'),
    );
  });
});
