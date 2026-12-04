import type { ExpenseTotals } from '@depadmin/shared';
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
import { ShareBar } from '@/features/summary/components/ShareBar';
import { yearPeriod } from '@/features/summary/period';
import { formatMoney, formatMonthName } from '@/lib/format';
import { Widget } from './Widget';

const TYPES = [
  ['cleaning', 'Limpieza'],
  ['garbage', 'Basura'],
  ['other', 'Otros egresos'],
] as const;

const percent = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—';

/** One period's expenses: its total, then each type with its share of it. */
function Totals({ title, totals }: { title: string; totals: ExpenseTotals }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex justify-between gap-2 font-medium first-letter:uppercase">
        <span>{title}</span>
        <span className="tabular-nums">{formatMoney(totals.total)}</span>
      </h3>
      <ul className="flex flex-col gap-2">
        {TYPES.map(([type, label]) => (
          <li key={type} className="flex flex-col gap-1">
            <span className="flex justify-between gap-2 text-muted-foreground">
              <span>{label}</span>
              <span className="tabular-nums">
                {formatMoney(totals[type])} · {percent(totals[type], totals.total)}
              </span>
            </span>
            <ShareBar
              label={`${label}: ${percent(totals[type], totals.total)}`}
              total={totals.total}
              parts={[{ value: totals[type], className: 'bg-hatch-expense' }]}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * What the building spent on cleaning, garbage and the rest, this month and this year, as
 * the summary adds it up (phase 41); it opens the year's summary.
 */
export function ExpensesCard() {
  return (
    <Widget name="expenses" title="Gastos">
      {(expenses) => (
        <Card size="sm" role="region" aria-labelledby="expenses">
          <CardHeader>
            <CardTitle>
              <h2 id="expenses">Gastos</h2>
            </CardTitle>
            <CardDescription>Por tipo, del mes y del año.</CardDescription>
            <CardAction>
              <Button
                variant="ghost"
                size="sm"
                render={<Link to="/history/summary" search={yearPeriod(expenses.year)} />}
              >
                Ver resumen
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {expenses.thisMonth ? (
              <Totals title={formatMonthName(expenses.month)} totals={expenses.thisMonth} />
            ) : (
              <p className="text-muted-foreground first-letter:uppercase">
                {formatMonthName(expenses.month)} no se ha abierto.
              </p>
            )}
            <Totals title={String(expenses.year)} totals={expenses.thisYear} />
          </CardContent>
        </Card>
      )}
    </Widget>
  );
}
