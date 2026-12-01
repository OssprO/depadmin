import {
  LocalDate,
  type Money,
  type MonthStatus,
  type ShiftResponsibility,
  UnitNumber,
  WRITE_GRACE_DAYS,
  WriteAccessPolicy,
  type WriteWindow,
  type YearMonth,
} from '../../../shared-kernel/index.js';

// The reminders the daily job sends (ADR-0035): what a depto has to pay, and the shift's
// tasks for whoever must do them. Each is worked out from the books as they are today, and
// is sent once (`ReminderKey`); one that is no longer true is simply not due any more.

export const REMINDER_KINDS = [
  'PAYMENT',
  'SHIFT_STARTS',
  'HANDOVER',
  'HANDOVER_UNCOVERED',
  'CLOSE_MONTHS',
  'CLOSE_LAST_DAY',
  'MONTH_LEFT_OPEN',
] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** What each depto has to pay goes out from the 1st, once its month is open, to the 10th. */
export const PAYMENT_DAYS = { from: 1, to: 10 } as const;
/** The shift's handover is announced from the 25th of its last month. */
export const SHIFT_NOTICE_DAY = 25;
/** The months over and still open, from the 3rd: two days to record their last rows. */
export const CLOSING_DAYS = { from: 3, to: 5 } as const;
/** How long the superadmin's warning of a month left open waits to go out. */
const LEFT_OPEN_DAYS = 3;
/** How far a shift is followed to name its last month. */
const MAX_SHIFT_MONTHS = 24;

/** What a depto still owes of one charge. */
export interface Due {
  readonly month: YearMonth;
  readonly type: 'MAINTENANCE_FEE' | 'SHIFT_SKIP_PENALTY';
  readonly outstanding: Money;
}

interface ReminderBase {
  /** The month it is about; with the kind and the depto, what makes it one of a kind. */
  readonly month: YearMonth;
  /** The last day it is of use: if it has not gone out by then, it never does. */
  readonly until: LocalDate;
}

/** To a depto's accounts: its owner, and for payments also its read-only users. */
interface UnitReminder extends ReminderBase {
  readonly unit: UnitNumber;
}

export type Reminder =
  /** What the depto owes, on the 1st: the month's charges and any earlier ones unpaid. */
  | (UnitReminder & { readonly kind: 'PAYMENT'; readonly dues: readonly Due[] })
  /** The depto takes the shift in `month`, through `through`. */
  | (UnitReminder & { readonly kind: 'SHIFT_STARTS'; readonly through: YearMonth })
  /**
   * The depto's shift ends before `month`: its handover runs to `lastDay`, to close
   * `toClose` and, if the next depto will not take the shift, record who covers it.
   */
  | (UnitReminder & {
      readonly kind: 'HANDOVER';
      readonly next: Successor;
      readonly toClose: readonly YearMonth[];
    })
  /** `month` started with nobody responsible, and the outgoing depto can still assign it. */
  | (UnitReminder & { readonly kind: 'HANDOVER_UNCOVERED'; readonly next: Successor })
  /** Months over and still open that the depto can close, through `until`. */
  | (UnitReminder & { readonly kind: 'CLOSE_MONTHS'; readonly months: readonly YearMonth[] })
  /** Today is the depto's last day to close these months. */
  | (UnitReminder & { readonly kind: 'CLOSE_LAST_DAY'; readonly months: readonly YearMonth[] })
  /** A month over and open that no owner can close any more: the superadmin's now. */
  | (ReminderBase & { readonly kind: 'MONTH_LEFT_OPEN'; readonly unit: null });

/** Who holds a month's shift, as the reminders see it. */
export interface Holders {
  /** The rotation's depto, before delegations. */
  readonly scheduled: UnitNumber;
  /**
   * Who administers it: the depto a delegation names, or else the scheduled one, while
   * active. A depto that skipped its shift may still act on it, but it is not reminded.
   */
  readonly administrators: readonly UnitNumber[];
}

/** Who takes the shift that starts in `from`. */
export interface Successor {
  readonly from: YearMonth;
  /** The rotation's depto, and the last month the rotation gives it. */
  readonly scheduled: UnitNumber;
  readonly through: YearMonth;
  /** Who will administer `from`: none when the scheduled depto is inactive and uncovered. */
  readonly administrators: readonly UnitNumber[];
  /** Whether someone other than the scheduled depto was already assigned. */
  readonly delegated: boolean;
}

/** What makes a reminder one of a kind: sent once, whatever the job does. */
export interface ReminderKey {
  readonly kind: ReminderKind;
  readonly month: YearMonth;
  /** A depto's number, or `superadmin`. */
  readonly recipient: string;
}

export const keyOf = (reminder: Reminder): ReminderKey => ({
  kind: reminder.kind,
  month: reminder.month,
  recipient: reminder.unit ? String(reminder.unit.value) : 'superadmin',
});

/** The books as the job finds them on `today`. */
export interface ReminderFacts {
  readonly today: LocalDate;
  /** The first live month (ADR-0023): the building's history is never reminded of. */
  readonly cutover: YearMonth;
  /** The state of each month's books, from the cutover through today's month. */
  readonly statusOf: (month: YearMonth) => MonthStatus;
  /** Who can act on each month, with delegations and inactive deptos applied. */
  readonly responsibility: ShiftResponsibility;
  /** Who holds each month's shift. */
  readonly holdersOf: (month: YearMonth) => Holders;
  /** What each depto still owes, oldest first. */
  readonly duesOf: (unit: UnitNumber) => readonly Due[];
}

const policy = new WriteAccessPolicy();

/** Every reminder due today. The job sends those not sent yet. */
export function remindersDue(facts: ReminderFacts): Reminder[] {
  if (facts.today.yearMonth.isBefore(facts.cutover)) return [];
  return [...paymentReminders(facts), ...shiftReminders(facts), ...closingReminders(facts)];
}

function paymentReminders(facts: ReminderFacts): Reminder[] {
  const { today } = facts;
  const month = today.yearMonth;
  if (today.day > PAYMENT_DAYS.to || facts.statusOf(month) === 'NOT_OPENED') return [];
  return UnitNumber.all().flatMap((unit): Reminder[] => {
    const dues = facts.duesOf(unit);
    if (dues.length === 0) return [];
    return [{ kind: 'PAYMENT', month, unit, until: dayOf(month, PAYMENT_DAYS.to), dues }];
  });
}

/**
 * Around a change of shift: from the 25th of the last month to the 5th of the first, the
 * deptos that take the shift and those that hand it over.
 */
function shiftReminders(facts: ReminderFacts): Reminder[] {
  const { today } = facts;
  const first = changeOfShift(today);
  if (!first || first.previous().isBefore(facts.cutover)) return [];
  const last = first.previous();
  const until = dayOf(first, WRITE_GRACE_DAYS);
  const next = successor(facts, first);
  const reminders: Reminder[] = [];
  for (const unit of UnitNumber.all()) {
    const before = administers(facts, unit, last);
    const after = administers(facts, unit, first);
    if (after && !before) {
      const through = lastMonthOf(first, (month) => administers(facts, unit, month));
      reminders.push({ kind: 'SHIFT_STARTS', month: first, unit, until, through });
    }
    if (!before || after) continue;
    const window = windowOf(facts, unit, last);
    if (!window || today.isAfter(window.to)) continue;
    reminders.push({
      kind: 'HANDOVER',
      month: first,
      unit,
      until: window.to,
      next,
      toClose: openMonths(facts, last).filter(
        (month) => administers(facts, unit, month) && canClose(facts, unit, month),
      ),
    });
    if (today.yearMonth.equals(first) && next.administrators.length === 0) {
      reminders.push({ kind: 'HANDOVER_UNCOVERED', month: first, unit, until: window.to, next });
    }
  }
  return reminders;
}

/**
 * The months over and still open: from the 3rd, to whoever can close them; on the last
 * day of their window, again; and once nobody but the superadmin can, to the superadmin.
 */
function closingReminders(facts: ReminderFacts): Reminder[] {
  const { today } = facts;
  const month = today.yearMonth;
  const over = openMonths(facts, month.previous());
  const reminders: Reminder[] = [];
  for (const unit of UnitNumber.all()) {
    const closable = over
      .filter((open) => administers(facts, unit, open))
      .map((open) => ({ open, window: windowOf(facts, unit, open) }))
      .filter(({ window }) => window && !today.isBefore(window.from) && !today.isAfter(window.to));
    const lastDay = closable.filter(({ window }) => window!.to.equals(today));
    if (lastDay.length > 0) {
      const months = lastDay.map(({ open }) => open);
      reminders.push({ kind: 'CLOSE_LAST_DAY', month, unit, until: today, months });
    }
    const later = closable.filter(({ window }) => !window!.to.equals(today));
    if (later.length > 0 && today.day >= CLOSING_DAYS.from && today.day <= CLOSING_DAYS.to) {
      reminders.push({
        kind: 'CLOSE_MONTHS',
        month,
        unit,
        until: minDay(later.map(({ window }) => window!.to)),
        months: later.map(({ open }) => open),
      });
    }
  }
  for (const open of over) {
    if (UnitNumber.all().some((unit) => canClose(facts, unit, open))) continue;
    const until = today.plusDays(LEFT_OPEN_DAYS - 1);
    reminders.push({ kind: 'MONTH_LEFT_OPEN', month: open, unit: null, until });
  }
  return reminders;
}

/**
 * The first month of the change of shift the job looks at today: next month's from the
 * 25th, this month's through the 5th (the handover), none in between.
 */
function changeOfShift(today: LocalDate): YearMonth | null {
  if (today.day >= SHIFT_NOTICE_DAY) return today.yearMonth.next();
  if (today.day <= WRITE_GRACE_DAYS) return today.yearMonth;
  return null;
}

function successor(facts: ReminderFacts, from: YearMonth): Successor {
  const { scheduled, administrators } = facts.holdersOf(from);
  return {
    from,
    scheduled,
    through: lastMonthOf(from, (month) => facts.holdersOf(month).scheduled.equals(scheduled)),
    administrators,
    delegated: administrators.some((unit) => !unit.equals(scheduled)),
  };
}

const administers = (facts: ReminderFacts, unit: UnitNumber, month: YearMonth) =>
  facts.holdersOf(month).administrators.some((holder) => holder.equals(unit));

/** The months from the cutover through `last` whose books are open, oldest first. */
function openMonths(facts: ReminderFacts, last: YearMonth): YearMonth[] {
  if (last.isBefore(facts.cutover)) return [];
  return facts.cutover.through(last).filter((month) => facts.statusOf(month) === 'OPEN');
}

const windowOf = (facts: ReminderFacts, unit: UnitNumber, month: YearMonth) =>
  policy.windowFor(unit, month, facts.responsibility);

/** Whether the depto's owner can still close the month (its window has not ended). */
function canClose(facts: ReminderFacts, unit: UnitNumber, month: YearMonth): boolean {
  const window: WriteWindow | null = windowOf(facts, unit, month);
  return window !== null && !facts.today.isAfter(window.to);
}

function lastMonthOf(first: YearMonth, holds: (month: YearMonth) => boolean): YearMonth {
  let last = first;
  for (let i = 0; i < MAX_SHIFT_MONTHS && holds(last.next()); i++) last = last.next();
  return last;
}

const dayOf = (month: YearMonth, day: number) => LocalDate.firstOf(month).plusDays(day - 1);

const minDay = (days: readonly LocalDate[]) =>
  days.reduce((earliest, day) => (day.isBefore(earliest) ? day : earliest));
