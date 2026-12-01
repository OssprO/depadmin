import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  type Instant,
  type LocalDate,
  Money,
  MOVEMENT_CATEGORIES,
  type MovementCategory,
  NotFoundError,
  type UnitNumber,
  ValidationError,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import type { AccountStatement } from '../../billing/application/index.js';
import { type CashMovement, ReadCashbook, totalsOf } from '../../cashbook/application/index.js';
import { REPORT_REPOSITORY, type ReportRepository, type ReportStatus } from '../domain/index.js';
import { GetAccounts } from './accounts.js';
import { liveTotalsOf } from './live-totals.js';
import { requireLedger } from './open-month.js';
import { REPORT_RENDERER, type ReportRenderer } from './report-document.js';

/** The longest period one summary covers: a whole cycle of shifts (20 months) fits. */
export const MAX_SUMMARY_MONTHS = 24;

/** How many of the period's other expenses it lists, the biggest first. */
export const BIGGEST_EXPENSES = 10;

/** One month's figures: closed, from its snapshot; open, live. */
export interface MonthFigures {
  readonly month: YearMonth;
  readonly status: ReportStatus;
  /** Of the building's history, before the accounts start. */
  readonly historical: boolean;
  readonly openingBalance: Money;
  readonly income: Money;
  readonly expense: Money;
  readonly closingBalance: Money;
  readonly byCategory: Readonly<Record<MovementCategory, Money>>;
}

/** A row the summary names among the period's biggest other expenses. */
export interface ExpenseLine {
  readonly date: LocalDate;
  readonly description: string | null;
  readonly amount: Money;
}

/**
 * How one month's fees were paid: within the month or ahead (an adelanto), after it, or not
 * yet. Only from the cut-over, when the accounts start.
 */
export interface FeeCollection {
  readonly month: YearMonth;
  readonly charged: Money;
  readonly onTime: Money;
  readonly late: Money;
  readonly owed: Money;
}

/** A depto's debt as each month ended: the months of fee it owed, and what it owed in all. */
export interface UnitArrears {
  readonly unit: UnitNumber;
  readonly months: readonly {
    readonly month: YearMonth;
    readonly monthsOwed: number;
    readonly owed: Money;
  }[];
}

export interface YearlySummary {
  readonly from: YearMonth;
  readonly to: YearMonth;
  /** The opened months of the period, oldest first. */
  readonly months: readonly MonthFigures[];
  readonly openingBalance: Money;
  readonly income: Money;
  readonly expense: Money;
  readonly closingBalance: Money;
  readonly byCategory: Readonly<Record<MovementCategory, Money>>;
  readonly biggestExpenses: readonly ExpenseLine[];
  /** The first month with accounts; fees and arrears are only from it. */
  readonly cutover: YearMonth;
  readonly fees: readonly FeeCollection[];
  readonly arrears: readonly UnitArrears[];
  readonly generatedAt: Instant;
}

const sumBy = (months: readonly MonthFigures[]): Readonly<Record<MovementCategory, Money>> =>
  Object.fromEntries(
    MOVEMENT_CATEGORIES.map((category) => [
      category,
      Money.sum(months.map((month) => month.byCategory[category])),
    ]),
  ) as Record<MovementCategory, Money>;

/** The month's fee line of each depto's statement. */
const feeLines = (statements: readonly AccountStatement[], month: YearMonth) =>
  statements.flatMap((statement) =>
    statement.lines.filter(
      (line) => line.charge.type === 'MAINTENANCE_FEE' && line.charge.month.equals(month),
    ),
  );

/**
 * A year, or any period of up to 24 months, of the books (phase 28): income and expense
 * month by month and by type, the balance at each month's end, the biggest other expenses,
 * how the fees were paid and each depto's arrears. Everyone can read it, like the books.
 * Closed months answer with their snapshot; open ones, live. Only the opened months of the
 * period count.
 */
@Injectable()
export class GetYearlySummary {
  constructor(
    @Inject(REPORT_REPOSITORY) private readonly reports: ReportRepository,
    private readonly cashbook: ReadCashbook,
    private readonly accounts: GetAccounts,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(from: YearMonth, to: YearMonth): Promise<YearlySummary> {
    if (from.isAfter(to) || from.monthsUntil(to) >= MAX_SUMMARY_MONTHS) {
      throw new ValidationError(
        'SUMMARY_RANGE_INVALID',
        `A summary covers 1 to ${MAX_SUMMARY_MONTHS} months, from ${from} to ${to}`,
      );
    }
    const ledger = requireLedger(await this.reports.loadLedger());
    const opened = ledger.reports.filter(
      (report) => !report.month.isBefore(from) && !report.month.isAfter(to),
    );
    const first = opened[0];
    const last = opened.at(-1);
    if (!first || !last) {
      throw new NotFoundError('REPORT_NOT_FOUND', `No month from ${from} to ${to} has opened`);
    }
    const [live, rows] = await Promise.all([
      liveTotalsOf(this.cashbook, ledger, last.month),
      this.cashbook.between(first.month, last.month),
    ]);
    const rowsOf = (month: YearMonth) => rows.filter((row) => row.month.equals(month));

    const months: MonthFigures[] = opened.map(({ month, status, snapshot }) => {
      const { income, expense } = snapshot ?? live(month);
      const { openingBalance, closingBalance } = ledger.balancesOf(month, live);
      return {
        month,
        status,
        historical: ledger.isHistory(month),
        openingBalance,
        income,
        expense,
        closingBalance,
        byCategory: totalsOf(rowsOf(month)).byCategory,
      };
    });

    const { cutover } = ledger.start;
    const liveMonths = months.filter((figures) => !figures.month.isBefore(cutover));
    const [now, ...asOfMonthEnd] = await Promise.all([
      this.accounts.all(),
      ...liveMonths.map((figures) => this.accounts.all(figures.month)),
    ]);

    return {
      from,
      to,
      months,
      openingBalance: months[0]!.openingBalance,
      income: Money.sum(months.map((month) => month.income)),
      expense: Money.sum(months.map((month) => month.expense)),
      closingBalance: months.at(-1)!.closingBalance,
      byCategory: sumBy(months),
      biggestExpenses: biggest(rows),
      cutover,
      fees: liveMonths.map(({ month }, index) => {
        const byEnd = feeLines(asOfMonthEnd[index] ?? [], month);
        const today = feeLines(now ?? [], month);
        const onTime = Money.sum(byEnd.map((line) => line.paid));
        const paid = Money.sum(today.map((line) => line.paid));
        return {
          month,
          charged: Money.sum(today.map((line) => line.charge.amount)),
          onTime,
          late: paid.minus(onTime),
          owed: Money.sum(today.map((line) => line.outstanding)),
        };
      }),
      arrears: (now ?? []).map((statement) => ({
        unit: statement.unit,
        months: liveMonths.map(({ month }, index) => {
          const atEnd = asOfMonthEnd[index]?.find((s) => s.unit.equals(statement.unit));
          return {
            month,
            monthsOwed:
              atEnd?.lines.filter(
                (line) => line.charge.type === 'MAINTENANCE_FEE' && line.outstanding.isPositive(),
              ).length ?? 0,
            owed: atEnd?.outstandingBalance ?? Money.ZERO,
          };
        }),
      })),
      generatedAt: this.clock.now(),
    };
  }
}

/** The period's other expenses, the biggest first; the earlier first among equals. */
function biggest(rows: readonly CashMovement[]): ExpenseLine[] {
  return rows
    .filter((row) => row.category === 'OTHER_EXPENSE')
    .sort((a, b) => b.amount.compareTo(a.amount) || a.date.compareTo(b.date))
    .slice(0, BIGGEST_EXPENSES)
    .map((row) => ({ date: row.date, description: row.details.description, amount: row.amount }));
}

/** The summary as a PDF, for everyone, like the report of a month. */
@Injectable()
export class RenderYearlySummary {
  constructor(
    private readonly summary: GetYearlySummary,
    @Inject(REPORT_RENDERER) private readonly renderer: ReportRenderer,
  ) {}

  async execute(from: YearMonth, to: YearMonth): Promise<Uint8Array> {
    return this.renderer.renderSummary(await this.summary.execute(from, to));
  }
}
