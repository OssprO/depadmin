import type {
  ActivityCalendar as ActivityCalendarResponse,
  ActivityEvent as ActivityEventResponse,
  AccountStatement as AccountStatementResponse,
  AccountSummary,
  Movement,
  MonthHistory as MonthHistoryResponse,
  MonthlyReport,
  OpeningBalance as OpeningBalanceResponse,
  UnitNumberValue,
} from '@depadmin/shared';
import type { Money, UnitNumber } from '../../../shared-kernel/index.js';
import type { CashMovement } from '../../cashbook/application/index.js';
import type { AccountStatement, OpeningBalance } from '../../billing/application/index.js';
import type {
  ActivityCalendar,
  ActivityEvent,
  MonthHistory,
  MonthlyReportView,
  ReportRow,
} from '../application/index.js';

const unit = (number: UnitNumber) => number.value as UnitNumberValue;
const centavos = (money: Money) => money.centavos;

export function toAccountSummary(statement: AccountStatement): AccountSummary {
  return {
    unit: unit(statement.unit),
    outstanding: centavos(statement.outstandingBalance),
    credit: centavos(statement.creditBalance),
  };
}

export function toAccountStatement(
  statement: AccountStatement,
  payments: readonly CashMovement[],
): AccountStatementResponse {
  return {
    ...toAccountSummary(statement),
    payments: payments.map((payment) => ({
      id: payment.id,
      date: String(payment.date),
      amount: centavos(payment.amount),
      receiptNumber: payment.receiptNumber,
    })),
    lines: statement.lines.map((line) => ({
      month: String(line.charge.month),
      type: line.charge.type,
      amount: centavos(line.charge.amount),
      paid: centavos(line.paid),
      outstanding: centavos(line.outstanding),
      status: line.status,
    })),
  };
}

function toMovement({ movement, coverage, attachments, receiptIssue }: ReportRow): Movement {
  const { details } = movement;
  return {
    id: movement.id,
    date: String(details.date),
    category: details.category,
    amount: centavos(details.amount),
    unit: details.unit && unit(details.unit),
    description: details.description,
    week: details.week && String(details.week),
    paymentMethod: details.paymentMethod ?? null,
    coverage: coverage.map((c) => ({
      month: String(c.month),
      type: c.type,
      amount: centavos(c.amount),
      settles: c.settles,
    })),
    receiptNumber: movement.receiptNumber,
    receiptIssue,
    attachments: attachments.map((file) => ({
      id: file.id,
      name: file.name,
      mediaType: file.mediaType,
      size: file.size,
    })),
  };
}

export function toMonthlyReport(view: MonthlyReportView): MonthlyReport {
  const { totals, balances, suggestions } = view;
  return {
    month: String(view.month),
    status: view.status,
    reportingStarted: view.reportingStarted,
    historical: view.historical,
    administration: view.administration && {
      scheduledUnit: unit(view.administration.scheduledUnit),
      responsibleUnits: view.administration.responsibleUnits.map(unit),
    },
    balances: balances && {
      opening: centavos(balances.opening),
      closing: centavos(balances.closing),
    },
    totals: {
      income: centavos(totals.income),
      expense: centavos(totals.expense),
      byCategory: {
        UNIT_PAYMENT: centavos(totals.byCategory.UNIT_PAYMENT),
        OTHER_INCOME: centavos(totals.byCategory.OTHER_INCOME),
        GARBAGE: centavos(totals.byCategory.GARBAGE),
        CLEANING: centavos(totals.byCategory.CLEANING),
        OTHER_EXPENSE: centavos(totals.byCategory.OTHER_EXPENSE),
      },
    },
    movements: view.rows.map(toMovement),
    canWrite: view.canWrite,
    canOpen: view.canOpen,
    canIssueReceipts: view.canIssueReceipts,
    canClose: view.canClose,
    canReopen: view.canReopen,
    suggestions: suggestions && {
      maintenanceFee: centavos(suggestions.maintenanceFee),
      cleaningPerVisit: centavos(suggestions.cleaningPerVisit),
      garbageWeekly: centavos(suggestions.garbageWeekly),
    },
    accounts: view.accounts.map(toAccountSummary),
    garbageWeeks: view.garbageWeeks.map((week) => ({
      week: String(week.week),
      payday: String(week.payday),
      status: week.status,
      paidBy: week.paidBy && { id: week.paidBy.id, date: String(week.paidBy.date) },
      suggestedDate: String(week.suggestedDate),
    })),
    cleaningPayouts: view.cleaningPayouts.map((payout) => ({
      weekStart: String(payout.weekStart),
      dates: payout.dates.map(String),
      total: centavos(payout.total),
    })),
  };
}

export function toMonthHistory(history: MonthHistory): MonthHistoryResponse {
  return {
    reportingStarted: history.reportingStarted,
    months: history.months.map((entry) => ({
      month: String(entry.month),
      status: entry.status,
      openingBalance: centavos(entry.openingBalance),
      income: centavos(entry.income),
      expense: centavos(entry.expense),
      closingBalance: centavos(entry.closingBalance),
      historical: entry.historical,
      canClose: entry.canClose,
      canReopen: entry.canReopen,
    })),
  };
}

export function toOpeningBalance(balance: OpeningBalance): OpeningBalanceResponse {
  return {
    unit: unit(balance.unit),
    debts: balance.charges.map((charge) => ({
      month: String(charge.month),
      type: charge.type,
      amount: centavos(charge.amount),
    })),
    credit: centavos(balance.credit),
  };
}

function toActivityEvent(event: ActivityEvent): ActivityEventResponse {
  switch (event.kind) {
    case 'SHIFT_START':
      return {
        kind: event.kind,
        period: { start: String(event.period.start), end: String(event.period.end) },
        scheduledUnit: unit(event.period.unit),
        administrators: event.administrators.map(unit),
      };
    case 'HANDOVER':
      return { kind: event.kind, units: event.units.map(unit), lastDay: String(event.lastDay) };
    case 'CLOSE_DEADLINE':
      return {
        kind: event.kind,
        months: event.months.map(({ month, closed }) => ({ month: String(month), closed })),
        units: event.units.map(unit),
      };
    case 'GARBAGE':
      return { kind: event.kind, week: String(event.week), status: event.status };
    case 'CLEANING':
      return event;
  }
}

export function toActivityCalendar(calendar: ActivityCalendar): ActivityCalendarResponse {
  return {
    month: String(calendar.month),
    today: String(calendar.today),
    days: calendar.days.map(({ date, events }) => ({
      date: String(date),
      events: events.map(toActivityEvent),
    })),
  };
}
