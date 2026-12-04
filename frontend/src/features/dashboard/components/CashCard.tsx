import type { Dashboard } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { historyQueryOptions, monthQueryOptions } from '@/features/book/api';
import { OpenMonthCard } from '@/features/book/components/OpenMonthCard';
import { BalanceChart } from '@/features/summary/components/BalanceChart';
import { buildingToday, formatMoney, formatMonth, formatMonthName } from '@/lib/format';
import { dashboardQueryOptions } from '../api';

/** "3.5 meses", "1 mes". */
const months = (count: number) =>
  `${count.toLocaleString('es-MX', { maximumFractionDigits: 1 })} ${count === 1 ? 'mes' : 'meses'}`;

/**
 * The cash over the last year (phase 41): each month's closing balance as a line, and how
 * many months of the average expense it pays. From the home's request; if that fails, the
 * card still shows the cash.
 */
function CashTrend({ cash }: { cash: Dashboard['cash'] | undefined }) {
  if (!cash?.ok) return null;
  const { balances, averageExpense, averagedMonths, monthsCovered } = cash.data;
  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      {monthsCovered !== null && averageExpense !== null && (
        <p>
          Alcanza para <span className="font-medium">{months(monthsCovered)}</span> de gasto, a{' '}
          {formatMoney(averageExpense)} al mes (promedio de{' '}
          {averagedMonths === 1 ? 'el último mes' : `los últimos ${averagedMonths} meses`}).
        </p>
      )}
      {balances.length > 1 && (
        <BalanceChart
          title="Saldo al cierre de cada mes"
          months={balances.map((row) => row.month)}
          balances={balances.map((row) => row.closingBalance)}
        />
      )}
    </div>
  );
}

/**
 * The cash on hand (the newest month's closing balance, live while it is open) and what came
 * in and went out this month, then the year's line and how long the cash lasts. Before the
 * month is opened, it offers to open it.
 */
export function CashCard() {
  const thisMonth = buildingToday().slice(0, 7);
  const history = useQuery(historyQueryOptions);
  const current = useQuery(monthQueryOptions(thisMonth));
  // Asked from the start, with the rest of the home: one request for every widget.
  const dashboard = useQuery(dashboardQueryOptions);

  if (history.isPending || current.isPending) {
    return <p className="text-xs/relaxed text-muted-foreground">Cargando la caja…</p>;
  }
  if (history.isError || current.isError) {
    return (
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs/relaxed text-muted-foreground">No se pudo cargar la caja.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void Promise.all([history.refetch(), current.refetch()])}
        >
          Reintentar
        </Button>
      </div>
    );
  }

  const latest = history.data.months[0];
  const month = current.data;
  return (
    <>
      {month.status === 'NOT_OPENED' && <OpenMonthCard report={month} />}
      {latest && (
        <Card role="region" aria-labelledby="cash">
          <CardHeader>
            <CardTitle>
              <h2 id="cash">Caja</h2>
            </CardTitle>
            <CardDescription>
              {latest.status === 'OPEN'
                ? 'Saldo actual, con lo anotado hasta hoy.'
                : `Saldo al cierre de ${formatMonth(latest.month)}.`}
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" render={<Link to="/book" />}>
                Ver libro
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="font-heading text-2xl font-bold tabular-nums">
              {formatMoney(latest.closingBalance)}
            </p>
            {month.status !== 'NOT_OPENED' && (
              <dl className="flex flex-col gap-1">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Ingresos de {formatMonthName(month.month)}
                  </dt>
                  <dd className="tabular-nums">+ {formatMoney(month.totals.income)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Egresos de {formatMonthName(month.month)}
                  </dt>
                  <dd className="tabular-nums">− {formatMoney(month.totals.expense)}</dd>
                </div>
              </dl>
            )}
            <CashTrend cash={dashboard.data?.cash} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
