import { describe, expect, it } from 'vitest';
import {
  LocalDate,
  Money,
  type MonthStatus,
  UnitNumber,
  YearMonth,
  YearMonthRange,
} from '../../../shared-kernel/index.js';
import { availability, delegation } from '../../shifts/domain/testing.js';
import { type ShiftDelegation, ShiftRotation, ShiftScheduler } from '../../shifts/domain/index.js';
import { type Due, keyOf, type Reminder, type ReminderFacts, remindersDue } from './reminder.js';

// The rotation from its anchor: 501 holds August and September of 2026, 502 October and
// November, 401 December and January. The books are live from August.

const m = (text: string) => YearMonth.parse(text);
const u = (n: number) => UnitNumber.of(n);
const scheduler = new ShiftScheduler(new ShiftRotation());

const fee = (month: string, pesos = 700): Due => ({
  month: m(month),
  type: 'MAINTENANCE_FEE',
  outstanding: Money.ofPesos(pesos),
});

interface Building {
  /** Months over that are still open; the others before today's month are closed. */
  open?: string[];
  inactive?: Record<number, YearMonthRange>;
  delegations?: ShiftDelegation[];
  dues?: Record<number, Due[]>;
  /** Whether today's month was opened yet (the job does it just after midnight). */
  monthOpened?: boolean;
}

function factsOn(today: string, building: Building = {}): ReminderFacts {
  const date = LocalDate.parse(today);
  const units = availability(building.inactive);
  const assignment = (month: YearMonth) =>
    scheduler.assignmentFor(month, building.delegations ?? [], units);
  return {
    today: date,
    cutover: m('2026-08'),
    statusOf: (month): MonthStatus => {
      if (month.equals(date.yearMonth)) {
        return building.monthOpened === false ? 'NOT_OPENED' : 'OPEN';
      }
      if (month.isAfter(date.yearMonth)) return 'NOT_OPENED';
      return building.open?.includes(String(month)) ? 'OPEN' : 'CLOSED';
    },
    responsibility: {
      isResponsible: (unit, month) => assignment(month).responsibleUnits.includes(unit),
    },
    holdersOf: (month) => {
      const { scheduledUnit, delegation: covering, responsibleUnits } = assignment(month);
      const delegate = covering?.delegateUnit;
      return {
        scheduled: scheduledUnit,
        administrators:
          delegate && responsibleUnits.includes(delegate) ? [delegate] : responsibleUnits,
      };
    },
    duesOf: (unit) => building.dues?.[unit.value] ?? [],
  };
}

const due = (today: string, building?: Building) => remindersDue(factsOn(today, building));
const ofKind = <K extends Reminder['kind']>(reminders: Reminder[], kind: K) =>
  reminders.filter(
    (reminder): reminder is Extract<Reminder, { kind: K }> => reminder.kind === kind,
  );
const summary = (reminders: Reminder[]) =>
  reminders.map((reminder) => `${reminder.kind} ${reminder.unit?.value ?? 'superadmin'}`);

describe('the payment reminder', () => {
  const dues = { 401: [fee('2026-12')], 302: [fee('2026-10'), fee('2026-11'), fee('2026-12')] };

  it('goes to each depto that owes something, from the 1st to the 10th', () => {
    const payments = ofKind(due('2026-12-01', { dues }), 'PAYMENT');

    expect(payments.map(({ unit }) => unit.value)).toEqual([302, 401]);
    expect(payments[0]).toEqual({
      kind: 'PAYMENT',
      month: m('2026-12'),
      unit: u(302),
      until: LocalDate.parse('2026-12-10'),
      dues: dues[302],
    });
    expect(ofKind(due('2026-12-10', { dues }), 'PAYMENT')).toHaveLength(2);
    expect(ofKind(due('2026-12-11', { dues }), 'PAYMENT')).toEqual([]);
  });

  it('waits for the month to open, which charges its fees', () => {
    expect(ofKind(due('2026-12-01', { dues, monthOpened: false }), 'PAYMENT')).toEqual([]);
  });
});

describe('the change of shift', () => {
  it('tells the depto that takes it and the one that hands it over, from the 25th', () => {
    expect(summary(due('2026-11-24'))).toEqual([]);

    const reminders = due('2026-11-25');
    expect(summary(reminders)).toEqual(['SHIFT_STARTS 401', 'HANDOVER 502']);
    expect(ofKind(reminders, 'SHIFT_STARTS')[0]).toEqual({
      kind: 'SHIFT_STARTS',
      month: m('2026-12'),
      unit: u(401),
      until: LocalDate.parse('2026-12-05'),
      through: m('2027-01'),
    });
    expect(ofKind(reminders, 'HANDOVER')[0]).toEqual({
      kind: 'HANDOVER',
      month: m('2026-12'),
      unit: u(502),
      // 502's handover: it can still act on November until 5 December.
      until: LocalDate.parse('2026-12-05'),
      next: {
        from: m('2026-12'),
        scheduled: u(401),
        through: m('2027-01'),
        administrators: [u(401)],
        delegated: false,
      },
      // November is still open on the 25th; October was closed.
      toClose: [m('2026-11')],
    });
  });

  it('is caught up through the 5th, the end of the handover, and not after', () => {
    expect(summary(due('2026-12-05'))).toEqual(['SHIFT_STARTS 401', 'HANDOVER 502']);
    expect(summary(due('2026-12-06'))).toEqual([]);
  });

  it('lists every month the outgoing depto must still close', () => {
    const [handover] = ofKind(due('2026-11-28', { open: ['2026-10'] }), 'HANDOVER');
    expect(handover?.toClose).toEqual([m('2026-10'), m('2026-11')]);
  });

  it('tells the depto that covered a shift, not the one that skipped it', () => {
    // 502 skipped its shift and 501 went on with October and November.
    const covered = { delegations: [delegation('2026-10..2026-11', 502, 501)] };
    expect(summary(due('2026-09-25', covered))).toEqual([]);
    expect(summary(due('2026-11-25', covered))).toEqual(['SHIFT_STARTS 401', 'HANDOVER 501']);
    expect(summary(due('2026-12-03', { ...covered, open: ['2026-11'] }))).toEqual([
      'SHIFT_STARTS 401',
      'HANDOVER 501',
      'CLOSE_MONTHS 501',
    ]);
  });

  it('says when the next shift is already assigned to someone else', () => {
    // 401 skips its shift and 502, the outgoing depto, goes on: nothing changes hands.
    const skipped = { delegations: [delegation('2026-12..2027-01', 401, 502)] };
    expect(summary(due('2026-11-26', skipped))).toEqual([]);

    const coveredBy302 = { delegations: [delegation('2026-12..2027-01', 401, 302)] };
    const reminders = due('2026-11-26', coveredBy302);
    expect(summary(reminders)).toEqual(['SHIFT_STARTS 302', 'HANDOVER 502']);
    expect(ofKind(reminders, 'HANDOVER')[0]?.next).toMatchObject({
      scheduled: u(401),
      administrators: [u(302)],
      delegated: true,
    });
  });

  it('warns the outgoing depto again when the shift started with nobody responsible', () => {
    // 401 is inactive from December and nobody covers it yet.
    const vacant = { inactive: { 401: YearMonthRange.startingAt(m('2026-12')) } };

    expect(summary(due('2026-11-25', vacant))).toEqual(['HANDOVER 502']);
    const reminders = due('2026-12-02', vacant);
    expect(summary(reminders)).toEqual(['HANDOVER 502', 'HANDOVER_UNCOVERED 502']);
    expect(ofKind(reminders, 'HANDOVER_UNCOVERED')[0]).toMatchObject({
      month: m('2026-12'),
      until: LocalDate.parse('2026-12-05'),
      next: { scheduled: u(401), through: m('2027-01'), administrators: [] },
    });
  });
});

describe('closing the months', () => {
  it('reminds whoever can close a month over and open, from the 3rd', () => {
    // December is 401's; it may close it until 5 February, when its shift and handover end.
    const open = { open: ['2026-12'] };
    expect(summary(due('2027-01-02', open))).toEqual([]);

    const [close] = ofKind(due('2027-01-03', open), 'CLOSE_MONTHS');
    expect(close).toEqual({
      kind: 'CLOSE_MONTHS',
      month: m('2027-01'),
      unit: u(401),
      until: LocalDate.parse('2027-02-05'),
      months: [m('2026-12')],
    });
    // Through the 5th, the last of the closing days (phase 43).
    expect(ofKind(due('2027-01-05', open), 'CLOSE_MONTHS')).toHaveLength(1);
    expect(ofKind(due('2027-01-06', open), 'CLOSE_MONTHS')).toEqual([]);
  });

  it('reminds again on the last day, and then tells the superadmin', () => {
    const open = { open: ['2026-11'] };

    expect(ofKind(due('2026-12-04', open), 'CLOSE_MONTHS')[0]).toMatchObject({
      unit: u(502),
      until: LocalDate.parse('2026-12-05'),
      months: [m('2026-11')],
    });
    const lastDay = due('2026-12-05', open);
    expect(ofKind(lastDay, 'CLOSE_MONTHS')).toEqual([]);
    expect(ofKind(lastDay, 'CLOSE_LAST_DAY')).toEqual([
      {
        kind: 'CLOSE_LAST_DAY',
        month: m('2026-12'),
        unit: u(502),
        until: LocalDate.parse('2026-12-05'),
        months: [m('2026-11')],
      },
    ]);
    expect(ofKind(lastDay, 'MONTH_LEFT_OPEN')).toEqual([]);

    expect(ofKind(due('2026-12-06', open), 'MONTH_LEFT_OPEN')).toEqual([
      {
        kind: 'MONTH_LEFT_OPEN',
        month: m('2026-11'),
        unit: null,
        until: LocalDate.parse('2026-12-08'),
      },
    ]);
    // Every day after, until it is closed; the job sends it once.
    expect(summary(due('2026-12-20', open))).toEqual(['MONTH_LEFT_OPEN superadmin']);
  });

  it("never reminds of the building's history", () => {
    const facts = factsOn('2026-08-03');
    const withHistory = { ...facts, statusOf: (): MonthStatus => 'OPEN' };
    expect(summary(remindersDue(withHistory))).toEqual([]);
  });
});

describe('the key of a reminder', () => {
  it('names the depto, or the superadmin', () => {
    const [handover] = due('2026-11-25');
    expect(keyOf(handover!)).toEqual({
      kind: 'SHIFT_STARTS',
      month: m('2026-12'),
      recipient: '401',
    });
    const [leftOpen] = due('2026-12-06', { open: ['2026-11'] });
    expect(keyOf(leftOpen!)).toEqual({
      kind: 'MONTH_LEFT_OPEN',
      month: m('2026-11'),
      recipient: 'superadmin',
    });
  });

  it('says nothing before the books go live', () => {
    expect(remindersDue({ ...factsOn('2026-07-28'), cutover: m('2026-08') })).toEqual([]);
  });
});
