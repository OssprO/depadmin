import type { Dashboard } from '@depadmin/shared';

const totals = (cleaning: number, garbage: number, other: number) => ({
  cleaning,
  garbage,
  other,
  total: cleaning + garbage + other,
});

/**
 * The home's widgets on 2 November 2026 (phase 41), for the given account's audience: the
 * books from August, November not opened yet. Pass a widget as `null` to leave it out.
 */
export function dashboardOf(changes: Partial<Dashboard> = {}): Dashboard {
  return {
    today: '2026-11-02',
    month: '2026-11',
    audience: 'OWNER',
    expenses: {
      ok: true,
      data: {
        month: '2026-11',
        thisMonth: null,
        year: 2026,
        thisYear: totals(81000, 180000, 312000),
      },
    },
    collection: {
      ok: true,
      data: { month: '2026-11', fees: null, units: 10, upToDate: 10, owing: [] },
    },
    cash: {
      ok: true,
      data: {
        balances: [
          { month: '2026-08', closingBalance: 586000 },
          { month: '2026-09', closingBalance: 444000 },
          { month: '2026-10', closingBalance: 613000 },
        ],
        balance: 613000,
        averageExpense: 158000,
        averagedMonths: 3,
        monthsCovered: 3.8,
      },
    },
    week: { ok: true, data: { from: '2026-11-02', to: '2026-11-08', days: [] } },
    biggestExpenses: { ok: true, data: { year: 2026, rows: [] } },
    rates: {
      ok: true,
      data: { maintenanceFee: 70000, cleaningPerVisit: 27000, garbageWeekly: 15000 },
    },
    myUnit: null,
    system: null,
    ...changes,
  };
}
