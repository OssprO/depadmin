import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  type Actor,
  CLOCK,
  type Clock,
  type Instant,
  type LocalDate,
  Money,
  NotFoundError,
  type UnitNumber,
  WriteAccessPolicy,
  YearMonth,
} from '../../../shared-kernel/index.js';
import type { AccountStatement } from '../../billing/application/index.js';
import { ReadCashbook } from '../../cashbook/application/index.js';
import { GetOutboxStatus, type OutboxStatus } from '../../mail/application/index.js';
import { ListExpiringAccounts, type User } from '../../identity/application/index.js';
import {
  type ActivityDay,
  type ActivityEvent,
  biggestExpenses,
  type ExpenseLine,
  type FeeStatus,
  GetAccounts,
  GetActivityCalendar,
  GetReportingStart,
  GetYearlySummary,
  type YearlySummary,
} from '../../reports/application/index.js';
import { GetRates, type Rates } from '../../settings/application/index.js';
import { LoadShiftCalendar, type ShiftCalendar } from '../../shifts/application/index.js';
import {
  type BackupFacts,
  SCHEDULED_JOBS,
  SYSTEM_FACTS,
  type SystemFacts,
} from './system-facts.js';

/** A widget's figures, or that they could not be read: the others still show (phase 41). */
export type Widget<T> = { readonly ok: true; readonly data: T } | { readonly ok: false };

/** Whose home it is, which decides the order of its widgets. */
export type Audience = 'SUPERADMIN' | 'ADMINISTRATOR' | 'OWNER' | 'READER';

/** The months the cash line and the payments go back, the current one included. */
export const DASHBOARD_MONTHS = 12;
/** The days «Esta semana» looks ahead, today included. */
export const WEEK_DAYS = 7;
/** How many of the year's other expenses the home lists. */
export const BIGGEST_OF_YEAR = 3;
/** A whole cycle of shifts (10 deptos, 2 months each): every depto's next one is in it. */
const CYCLE_MONTHS = 20;

export interface ExpenseTotals {
  readonly cleaning: Money;
  readonly garbage: Money;
  readonly other: Money;
  readonly total: Money;
}

export interface ExpensesWidget {
  readonly month: YearMonth;
  /** Null while the month has not opened. */
  readonly thisMonth: ExpenseTotals | null;
  readonly year: number;
  readonly thisYear: ExpenseTotals;
}

export interface CollectionWidget {
  readonly month: YearMonth;
  /** This month's fees: charged, paid so far and owed; null before it opens. */
  readonly fees: { readonly charged: Money; readonly paid: Money; readonly owed: Money } | null;
  readonly units: number;
  /** Deptos that owe nothing from earlier months: this month's fee is not late yet. */
  readonly upToDate: number;
  /** Who owes anything, the largest debt first, with how much of it is from earlier months. */
  readonly owing: readonly {
    readonly unit: UnitNumber;
    readonly outstanding: Money;
    readonly overdue: Money;
  }[];
}

export interface CashWidget {
  /** Each month's closing balance (live while open), oldest first. */
  readonly balances: readonly { readonly month: YearMonth; readonly closingBalance: Money }[];
  /** The newest month's closing balance: the cash on hand. */
  readonly balance: Money;
  /** The average expense of the finished months among the last twelve; null without any. */
  readonly averageExpense: Money | null;
  readonly averagedMonths: number;
  /** How many months of that expense the cash pays, to a tenth; null without an average. */
  readonly monthsCovered: number | null;
}

export interface WeekWidget {
  readonly from: LocalDate;
  readonly to: LocalDate;
  /** Only the days with something, in order. */
  readonly days: readonly ActivityDay[];
}

export interface BiggestExpensesWidget {
  readonly year: number;
  readonly rows: readonly ExpenseLine[];
}

export interface MyUnitWidget {
  readonly unit: UnitNumber;
  readonly outstanding: Money;
  readonly thisMonth: Money;
  readonly earlier: Money;
  /** The depto's period in the cycle from the current month; `current` when it is now. */
  readonly nextShift: {
    readonly start: YearMonth;
    readonly end: YearMonth;
    readonly current: boolean;
  } | null;
  /** How it paid each month's fee, oldest first, from the cut-over. */
  readonly payments: readonly { readonly month: YearMonth; readonly fee: FeeStatus }[];
}

export interface SystemWidget {
  readonly version: string;
  readonly backups: BackupFacts;
  readonly jobs: readonly {
    readonly name: string;
    readonly lastRunAt: Instant | null;
    readonly failed: boolean;
    /** It has not run for longer than its schedule allows, or never. */
    readonly late: boolean;
  }[];
  readonly emails: OutboxStatus;
  readonly expiring: readonly User[];
}

/**
 * Every widget of the home. `null` means it is not for this account (no depto, not the
 * superadmin) or has nothing to show yet (the books have not started).
 */
export interface Dashboard {
  readonly today: LocalDate;
  readonly month: YearMonth;
  readonly audience: Audience;
  readonly expenses: Widget<ExpensesWidget> | null;
  readonly collection: Widget<CollectionWidget> | null;
  readonly cash: Widget<CashWidget> | null;
  readonly week: Widget<WeekWidget> | null;
  readonly biggestExpenses: Widget<BiggestExpensesWidget> | null;
  readonly rates: Widget<Rates> | null;
  readonly myUnit: Widget<MyUnitWidget> | null;
  readonly system: Widget<SystemWidget> | null;
}

const policy = new WriteAccessPolicy();

/** Each value loads once, the first time a widget asks for it. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => (value ??= load());
}

const totals = (months: YearlySummary['months']): ExpenseTotals => {
  const sum = (pick: (m: YearlySummary['months'][number]) => Money) => Money.sum(months.map(pick));
  return {
    cleaning: sum((m) => m.byCategory.CLEANING),
    garbage: sum((m) => m.byCategory.GARBAGE),
    other: sum((m) => m.byCategory.OTHER_EXPENSE),
    total: sum((m) => m.expense),
  };
};

/** What a statement still owes from before `month`, and from `month` itself. */
function owedOf(statement: AccountStatement, month: YearMonth) {
  const sum = (keep: (charged: YearMonth) => boolean) =>
    Money.sum(
      statement.lines.filter((line) => keep(line.charge.month)).map((line) => line.outstanding),
    );
  return {
    overdue: sum((charged) => charged.isBefore(month)),
    thisMonth: sum((charged) => charged.equals(month)),
  };
}

/**
 * The home's figures in one read (phase 41): the building's expenses by type, this month's
 * collection, the cash over a year and how long it lasts, this week in the building, the
 * year's biggest expenses, the rates, the caller's depto and, for the superadmin, the
 * system. Every figure comes from the use cases that compute it elsewhere (the summary, the
 * accounts, the activity calendar), so the home and those screens always agree. Each widget
 * loads on its own: one that fails is reported as such, and the rest still show.
 */
@Injectable()
export class GetDashboard {
  private readonly logger = new Logger(GetDashboard.name);

  constructor(
    private readonly reportingStart: GetReportingStart,
    private readonly summaries: GetYearlySummary,
    private readonly accounts: GetAccounts,
    private readonly activity: GetActivityCalendar,
    private readonly cashbook: ReadCashbook,
    private readonly calendars: LoadShiftCalendar,
    private readonly rates: GetRates,
    private readonly outbox: GetOutboxStatus,
    private readonly expiringAccounts: ListExpiringAccounts,
    @Inject(SYSTEM_FACTS) private readonly facts: SystemFacts,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor): Promise<Dashboard> {
    const today = this.clock.today();
    const month = today.yearMonth;
    const start = once(() => this.reportingStart.execute());
    const summary = once(async () => {
      if (!(await start())) return null;
      try {
        return await this.summaries.execute(month.plus(-DASHBOARD_MONTHS), month);
      } catch (error) {
        // No month of the last year has opened yet.
        if (error instanceof NotFoundError) return null;
        throw error;
      }
    });
    const statements = once(() => this.accounts.all());
    const calendar = once(() => this.calendars.execute(month, month.plus(CYCLE_MONTHS - 1)));
    const books = async <T>(build: (summary: YearlySummary) => T | Promise<T>) => {
      const loaded = await summary();
      return loaded && build(loaded);
    };

    const unit = actor.role === 'SUPERADMIN' ? null : actor.unit;
    const [audience, expenses, collection, cash, week, biggest, rates, myUnit, system] =
      await Promise.all([
        this.audienceOf(actor, today, calendar),
        this.widget('expenses', () => books((s) => this.expensesOf(s, month))),
        this.widget('collection', () => books((s) => this.collectionOf(s, month, statements))),
        this.widget('cash', () => books((s) => this.cashOf(s, month))),
        this.widget('week', () => this.weekFrom(today)),
        this.widget('biggestExpenses', () => this.biggestOfYear(month, start)),
        this.widget('rates', () => this.rates.forMonth(month)),
        this.widget('myUnit', () =>
          unit ? this.myUnit(unit, month, summary, statements, calendar) : null,
        ),
        this.widget('system', () => (actor.role === 'SUPERADMIN' ? this.system(actor) : null)),
      ]);
    return {
      today,
      month,
      audience,
      expenses,
      collection,
      cash,
      week,
      biggestExpenses: biggest,
      rates,
      myUnit,
      system,
    };
  }

  /** Loads one widget: null when it does not apply, a failure when it throws. */
  private async widget<T>(name: string, load: () => Promise<T | null> | T | null) {
    try {
      const data = await load();
      return data === null ? null : ({ ok: true, data } as const);
    } catch (error) {
      this.logger.error(`The home could not load ${name}`, error);
      return { ok: false } as const;
    }
  }

  /** The superadmin; the owner who administers today (or covers); any other owner; a reader. */
  private async audienceOf(
    actor: Actor,
    today: LocalDate,
    calendar: () => Promise<ShiftCalendar>,
  ): Promise<Audience> {
    if (actor.role === 'SUPERADMIN' || actor.role === 'READER') return actor.role;
    try {
      return policy.governs({ actor, today, responsibility: await calendar() })
        ? 'ADMINISTRATOR'
        : 'OWNER';
    } catch (error) {
      this.logger.error('The home could not tell who administers', error);
      return 'OWNER';
    }
  }

  private expensesOf(summary: YearlySummary, month: YearMonth): ExpensesWidget {
    const current = summary.months.find((figures) => figures.month.equals(month));
    return {
      month,
      thisMonth: current ? totals([current]) : null,
      year: month.year,
      thisYear: totals(summary.months.filter((figures) => figures.month.year === month.year)),
    };
  }

  private async collectionOf(
    summary: YearlySummary,
    month: YearMonth,
    statements: () => Promise<AccountStatement[]>,
  ): Promise<CollectionWidget> {
    const all = await statements();
    const fee = summary.fees.find((fees) => fees.month.equals(month));
    const owing = all
      .filter((statement) => statement.outstandingBalance.isPositive())
      .map((statement) => ({
        unit: statement.unit,
        outstanding: statement.outstandingBalance,
        overdue: owedOf(statement, month).overdue,
      }))
      .sort((a, b) => b.outstanding.compareTo(a.outstanding) || a.unit.value - b.unit.value);
    return {
      month,
      fees: fee ? { charged: fee.charged, paid: fee.onTime.plus(fee.late), owed: fee.owed } : null,
      units: all.length,
      upToDate: all.filter((statement) => !owedOf(statement, month).overdue.isPositive()).length,
      owing,
    };
  }

  private cashOf(summary: YearlySummary, month: YearMonth): CashWidget {
    const recent = summary.months.filter(
      (figures) => !figures.month.isBefore(month.plus(1 - DASHBOARD_MONTHS)),
    );
    const finished = summary.months.filter((figures) => figures.month.isBefore(month));
    const averageExpense =
      finished.length > 0
        ? Money.ofCentavos(
            Math.round(Money.sum(finished.map((f) => f.expense)).centavos / finished.length),
          )
        : null;
    const balance = summary.closingBalance;
    return {
      balances: recent.map(({ month: m, closingBalance }) => ({ month: m, closingBalance })),
      balance,
      averageExpense,
      averagedMonths: finished.length,
      monthsCovered:
        averageExpense?.isPositive() === true
          ? Math.max(0, Math.floor((balance.centavos / averageExpense.centavos) * 10) / 10)
          : null,
    };
  }

  /**
   * The next seven days of the activity calendar, without the cleaning visits (they are what
   * was recorded, not what comes) and with a handover once, on its first day in the week.
   */
  private async weekFrom(today: LocalDate): Promise<WeekWidget> {
    const to = today.plusDays(WEEK_DAYS - 1);
    const months = to.yearMonth.equals(today.yearMonth)
      ? [today.yearMonth]
      : [today.yearMonth, to.yearMonth];
    const calendars = await Promise.all(months.map((m) => this.activity.execute(m)));
    let handover = false;
    const days = calendars
      .flatMap((calendar) => calendar.days)
      .filter(({ date }) => !date.isBefore(today) && !date.isAfter(to))
      .map(({ date, events }) => ({
        date,
        events: events.filter((event: ActivityEvent) => {
          if (event.kind === 'CLEANING') return false;
          if (event.kind !== 'HANDOVER') return true;
          if (handover) return false;
          handover = true;
          return true;
        }),
      }))
      .filter(({ events }) => events.length > 0);
    return { from: today, to, days };
  }

  /** The year's three biggest other expenses, as the summary picks them. */
  private async biggestOfYear(
    month: YearMonth,
    start: () => Promise<{ readonly month: YearMonth } | null>,
  ): Promise<BiggestExpensesWidget | null> {
    const started = await start();
    if (!started || started.month.isAfter(month)) return null;
    const january = YearMonth.of(month.year, 1);
    const from = started.month.isAfter(january) ? started.month : january;
    const rows = await this.cashbook.between(from, month);
    return { year: month.year, rows: biggestExpenses(rows, BIGGEST_OF_YEAR) };
  }

  private async myUnit(
    unit: UnitNumber,
    month: YearMonth,
    summary: () => Promise<YearlySummary | null>,
    statements: () => Promise<AccountStatement[]>,
    calendar: () => Promise<ShiftCalendar>,
  ): Promise<MyUnitWidget> {
    const [loaded, all, shifts] = await Promise.all([summary(), statements(), calendar()]);
    const statement = all.find((s) => s.unit.equals(unit));
    const owed = statement
      ? owedOf(statement, month)
      : { overdue: Money.ZERO, thisMonth: Money.ZERO };
    const first = month.plus(1 - DASHBOARD_MONTHS);
    const payments =
      loaded?.arrears
        .find((row) => row.unit.equals(unit))
        ?.months.filter((m) => !m.month.isBefore(first))
        .map(({ month: m, fee }) => ({ month: m, fee })) ?? [];
    return {
      unit,
      outstanding: statement?.outstandingBalance ?? Money.ZERO,
      thisMonth: owed.thisMonth,
      earlier: owed.overdue,
      nextShift: nextShiftOf(unit, month, shifts),
      payments,
    };
  }

  private async system(actor: Actor): Promise<SystemWidget> {
    const now = this.clock.now();
    const [runs, backups, emails, expiring] = await Promise.all([
      this.facts.jobRuns(),
      this.facts.backups(),
      this.outbox.execute(actor),
      this.expiringAccounts.execute(actor),
    ]);
    return {
      version: this.facts.version(),
      backups,
      jobs: SCHEDULED_JOBS.map(({ name, lateAfterHours }) => {
        const run = runs.find((r) => r.name === name);
        const lateAt = run?.lastRunAt.plusSeconds(lateAfterHours * 3600);
        return {
          name,
          lastRunAt: run?.lastRunAt ?? null,
          failed: run?.failed ?? false,
          late: !lateAt || lateAt.isBefore(now),
        };
      }),
      emails,
      expiring,
    };
  }
}

/** The depto's period in the cycle that starts with `month`, if the rotation has begun. */
function nextShiftOf(unit: UnitNumber, month: YearMonth, calendar: ShiftCalendar) {
  for (const candidate of month.through(month.plus(CYCLE_MONTHS - 1))) {
    const { period, beforeRotation } = calendar.assignmentFor(candidate);
    if (!beforeRotation && period.unit.equals(unit)) {
      return {
        start: period.start,
        end: period.end,
        current: !month.isBefore(period.start) && !month.isAfter(period.end),
      };
    }
  }
  return null;
}
