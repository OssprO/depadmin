import type {
  ActivityEvent as ActivityEventResponse,
  Dashboard as DashboardResponse,
  ScheduledJob,
  UnitNumberValue,
} from '@depadmin/shared';
import type { Money, UnitNumber } from '../../../shared-kernel/index.js';
import type { ActivityEvent } from '../../reports/application/index.js';
import type { Dashboard, ExpenseTotals, Widget } from '../application/index.js';

const unit = (number: UnitNumber) => number.value as UnitNumberValue;
const centavos = (money: Money) => money.centavos;

/** A widget as JSON: its figures through `present`, its failure or its absence as they are. */
function present<T, R>(
  value: Widget<T> | null,
  map: (data: T) => R,
): { ok: true; data: R } | { ok: false } | null {
  if (value === null) return null;
  return value.ok ? { ok: true, data: map(value.data) } : { ok: false };
}

const totals = (figures: ExpenseTotals) => ({
  cleaning: centavos(figures.cleaning),
  garbage: centavos(figures.garbage),
  other: centavos(figures.other),
  total: centavos(figures.total),
});

/** An event of the activity calendar, as `GET /api/activity-calendar` writes it. */
function toEvent(event: ActivityEvent): ActivityEventResponse {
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

export function toDashboard(dashboard: Dashboard): DashboardResponse {
  return {
    today: String(dashboard.today),
    month: String(dashboard.month),
    audience: dashboard.audience,
    expenses: present(dashboard.expenses, (data) => ({
      month: String(data.month),
      thisMonth: data.thisMonth && totals(data.thisMonth),
      year: data.year,
      thisYear: totals(data.thisYear),
    })),
    collection: present(dashboard.collection, (data) => ({
      month: String(data.month),
      fees: data.fees && {
        charged: centavos(data.fees.charged),
        paid: centavos(data.fees.paid),
        owed: centavos(data.fees.owed),
      },
      units: data.units,
      upToDate: data.upToDate,
      owing: data.owing.map((row) => ({
        unit: unit(row.unit),
        outstanding: centavos(row.outstanding),
        overdue: centavos(row.overdue),
      })),
    })),
    cash: present(dashboard.cash, (data) => ({
      balances: data.balances.map((row) => ({
        month: String(row.month),
        closingBalance: centavos(row.closingBalance),
      })),
      balance: centavos(data.balance),
      averageExpense: data.averageExpense && centavos(data.averageExpense),
      averagedMonths: data.averagedMonths,
      monthsCovered: data.monthsCovered,
    })),
    week: present(dashboard.week, (data) => ({
      from: String(data.from),
      to: String(data.to),
      days: data.days.map((day) => ({ date: String(day.date), events: day.events.map(toEvent) })),
    })),
    biggestExpenses: present(dashboard.biggestExpenses, (data) => ({
      year: data.year,
      rows: data.rows.map((row) => ({
        date: String(row.date),
        description: row.description,
        amount: centavos(row.amount),
      })),
    })),
    rates: present(dashboard.rates, (data) => ({
      maintenanceFee: centavos(data.maintenanceFee),
      cleaningPerVisit: centavos(data.cleaningPerVisit),
      garbageWeekly: centavos(data.garbageWeekly),
    })),
    myUnit: present(dashboard.myUnit, (data) => ({
      unit: unit(data.unit),
      outstanding: centavos(data.outstanding),
      thisMonth: centavos(data.thisMonth),
      earlier: centavos(data.earlier),
      nextShift: data.nextShift && {
        start: String(data.nextShift.start),
        end: String(data.nextShift.end),
        current: data.nextShift.current,
      },
      payments: data.payments.map((row) => ({ month: String(row.month), fee: row.fee })),
    })),
    system: present(dashboard.system, (data) => ({
      version: data.version,
      backups: {
        lastNightly: data.backups.lastNightly && String(data.backups.lastNightly),
        lastLocal: data.backups.lastLocal && String(data.backups.lastLocal),
      },
      jobs: data.jobs.map((job) => ({
        name: job.name as ScheduledJob,
        lastRunAt: job.lastRunAt && String(job.lastRunAt),
        failed: job.failed,
        late: job.late,
      })),
      emails: {
        delivers: data.emails.delivers,
        pending: data.emails.pending,
        oldestPendingAt: data.emails.oldestPendingAt && String(data.emails.oldestPendingAt),
        failed: data.emails.failed,
        expired: data.emails.expired,
        since: String(data.emails.since),
      },
      expiring: data.expiring.map((user) => ({
        username: user.username,
        role: user.role,
        unit: user.unit && unit(user.unit),
        expiresOn: String(user.expiresOn),
      })),
    })),
  };
}
