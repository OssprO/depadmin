import { MAX_SUMMARY_MONTHS, type MovementCategory, type Summary } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { FileActions } from '@/components/FileActions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { historyQueryOptions } from '@/features/book/api';
import {
  buildingToday,
  formatFullDate,
  formatMoney,
  formatMonth,
  formatMonthRange,
  formatMonthShort,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/http';
import { fetchSummaryPdf, summaryQueryOptions } from '../api';
import { BalanceChart } from '../components/BalanceChart';
import { MonthChart } from '../components/MonthChart';
import { ShareBar } from '../components/ShareBar';
import { isValidPeriod, lastTwelve, type Period, yearPeriod } from '../period';

const INCOMES: readonly MovementCategory[] = ['UNIT_PAYMENT', 'OTHER_INCOME'];
const EXPENSES: readonly MovementCategory[] = ['GARBAGE', 'CLEANING', 'OTHER_EXPENSE'];
const TYPE: Record<MovementCategory, string> = {
  UNIT_PAYMENT: 'Pagos de deptos',
  OTHER_INCOME: 'Otros ingresos',
  GARBAGE: 'Basura',
  CLEANING: 'Limpieza',
  OTHER_EXPENSE: 'Otros egresos',
};

const percent = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card size="sm" role="region" aria-label={title}>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

/** Choose a year, the last twelve months, or any months up to 24. */
function PeriodPicker({
  period,
  years,
  onChange,
}: {
  period: Period;
  years: readonly number[];
  onChange: (period: Period) => void;
}) {
  const thisMonth = buildingToday().slice(0, 7);
  const choice = (label: string, value: Period) => {
    const selected = value.from === period.from && value.to === period.to;
    return (
      <Button
        key={label}
        variant={selected ? 'default' : 'outline'}
        size="sm"
        aria-pressed={selected}
        onClick={() => onChange(value)}
      >
        {label}
      </Button>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Periodo" className="flex flex-wrap gap-2">
        {years.map((year) => choice(String(year), yearPeriod(year)))}
        {/* In December the last twelve months are this year. */}
        {!thisMonth.endsWith('-12') && choice('Últimos 12 meses', lastTwelve(thisMonth))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['from', 'to'] as const).map((name) => (
          <Field key={name}>
            <FieldLabel htmlFor={`summary-${name}`}>
              {name === 'from' ? 'Desde' : 'Hasta'}
            </FieldLabel>
            <Input
              id={`summary-${name}`}
              type="month"
              value={period[name]}
              onChange={(event) => onChange({ ...period, [name]: event.target.value })}
            />
          </Field>
        ))}
      </div>
    </div>
  );
}

function Totals({ summary }: { summary: Summary }) {
  const tile = (label: string, value: number, accent?: string) => (
    <div className={cn('flex flex-col gap-1 border p-3', accent)}>
      <span className="text-muted-foreground">{label}</span>
      <span className="font-heading text-lg font-bold tabular-nums">{formatMoney(value)}</span>
    </div>
  );
  return (
    <div role="group" aria-label="Totales" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tile('Saldo al inicio', summary.openingBalance)}
      {tile('Ingresos', summary.income, 'border-b-4 border-b-income')}
      {tile('Egresos', summary.expense, 'border-b-4 border-b-expense')}
      {tile('Saldo al final', summary.closingBalance)}
    </div>
  );
}

function MonthByMonth({ summary }: { summary: Summary }) {
  return (
    <Section title="Mes por mes">
      <MonthChart
        title="Ingresos y egresos de cada mes"
        months={summary.months.map((month) => month.month)}
        income={summary.months.map((month) => month.income)}
        expense={summary.months.map((month) => month.expense)}
      />
      <h3 className="border-t pt-3 font-medium">Saldo al cierre de cada mes</h3>
      <BalanceChart
        title="Saldo al cierre de cada mes"
        months={summary.months.map((month) => month.month)}
        balances={summary.months.map((month) => month.closingBalance)}
      />
      <details>
        <summary className="cursor-pointer text-muted-foreground">Ver las cifras</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="text-left font-normal">
                Mes
              </th>
              <th scope="col" className="pl-3 text-right font-normal">
                Ingresos
              </th>
              <th scope="col" className="pl-3 text-right font-normal">
                Egresos
              </th>
              <th scope="col" className="pl-3 text-right font-normal">
                Saldo final
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.months.map((month) => (
              <tr key={month.month} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {formatMonth(month.month)}
                  {month.status === 'OPEN' && ' (abierto)'}
                </th>
                <td className="pl-3 text-right whitespace-nowrap">{formatMoney(month.income)}</td>
                <td className="pl-3 text-right whitespace-nowrap">{formatMoney(month.expense)}</td>
                <td className="pl-3 text-right whitespace-nowrap">
                  {formatMoney(month.closingBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Section>
  );
}

function ByType({ summary }: { summary: Summary }) {
  const row = (category: MovementCategory, whole: number, className: string) => (
    <li key={category} className="flex flex-col gap-1">
      <span className="flex justify-between gap-2">
        <span>{TYPE[category]}</span>
        <span className="tabular-nums">
          {formatMoney(summary.byCategory[category] ?? 0)} ·{' '}
          {percent(summary.byCategory[category] ?? 0, whole)}
        </span>
      </span>
      <ShareBar
        label={`${TYPE[category]}: ${percent(summary.byCategory[category] ?? 0, whole)}`}
        total={whole}
        parts={[{ value: summary.byCategory[category] ?? 0, className }]}
      />
    </li>
  );
  return (
    <Section title="De dónde entró y en qué se gastó">
      <ul className="flex flex-col gap-3">
        {INCOMES.map((c) => row(c, summary.income, 'bg-income'))}
      </ul>
      <ul className="flex flex-col gap-3 border-t pt-3">
        {EXPENSES.map((c) => row(c, summary.expense, 'bg-hatch-expense'))}
      </ul>
      {summary.biggestExpenses.length > 0 && (
        <>
          <h3 className="border-t pt-3 font-medium">Los otros egresos más grandes</h3>
          <ol className="flex flex-col gap-1">
            {summary.biggestExpenses.map((row, index) => (
              <li key={index} className="flex justify-between gap-2">
                <span>
                  {row.description ?? 'Otro egreso'}{' '}
                  <span className="text-muted-foreground">· {formatFullDate(row.date)}</span>
                </span>
                <span className="tabular-nums">{formatMoney(row.amount)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}

function Fees({ summary }: { summary: Summary }) {
  if (summary.fees.length === 0) {
    return (
      <Section title="Cuotas cobradas">
        <p className="text-muted-foreground">
          Las cuentas por depto empiezan en {formatMonth(summary.cutover)}: antes, el libro tiene
          los movimientos de las hojas de papel, sin cuotas por depto.
        </p>
      </Section>
    );
  }
  return (
    <Section
      title="Cuotas cobradas"
      description="De las cuotas de cada mes: lo pagado dentro del mes o por adelantado, lo pagado después, y lo que se debe hoy."
    >
      <ul className="flex flex-col gap-3">
        {summary.fees.map((fee) => (
          <li key={fee.month} className="flex flex-col gap-1">
            <span className="flex flex-wrap justify-between gap-x-2">
              <span className="font-medium">{formatMonth(fee.month)}</span>
              <span className="text-muted-foreground tabular-nums">
                A tiempo {formatMoney(fee.onTime)} · tarde {formatMoney(fee.late)} · pendiente{' '}
                {formatMoney(fee.owed)}
              </span>
            </span>
            <ShareBar
              label={`${formatMonth(fee.month)}: ${percent(fee.onTime, fee.charged)} a tiempo`}
              total={fee.charged}
              parts={[
                { value: fee.onTime, className: 'bg-income' },
                { value: fee.late, className: 'bg-amber-500' },
                { value: fee.owed, className: 'bg-hatch-expense' },
              ]}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** How many months of fee each depto owed as each month ended: a number, not only a shade. */
function Arrears({ summary }: { summary: Summary }) {
  if (summary.fees.length === 0) return null;
  const shade = (months: number) =>
    months === 0
      ? ''
      : months === 1
        ? 'bg-expense/15'
        : months === 2
          ? 'bg-expense/30'
          : 'bg-expense/50';
  return (
    <Section
      title="Atrasos por depto"
      description="Cuántos meses de cuota debía cada depto al cierre de cada mes."
    >
      <div className="overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="text-left font-normal">
                Depto
              </th>
              {summary.fees.map((fee) => (
                <th key={fee.month} scope="col" className="px-1 text-center font-normal">
                  {formatMonthShort(fee.month)}
                  <span className="block text-xs">{fee.month.slice(2, 4)}</span>
                </th>
              ))}
              <th scope="col" className="text-right font-normal">
                Debía al final
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.arrears.map((row) => (
              <tr key={row.unit} className="border-t">
                <th scope="row" className="py-1 text-left font-medium">
                  {row.unit}
                </th>
                {row.months.map((month) => (
                  <td key={month.month} className={cn('px-1 text-center', shade(month.monthsOwed))}>
                    {month.monthsOwed === 0 ? '' : month.monthsOwed}
                  </td>
                ))}
                <td className="pl-3 text-right whitespace-nowrap">
                  {formatMoney(row.months.at(-1)?.owed ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/**
 * A year of the books, or up to 24 months (phase 28): totals, month by month, by type, the
 * biggest expenses, how the fees were paid and each depto's arrears; and its PDF. Everyone
 * reads it, like the books.
 */
export function SummaryPage({
  period,
  onPeriodChange,
}: {
  period: Period;
  onPeriodChange: (period: Period) => void;
}) {
  const history = useQuery(historyQueryOptions);
  // The years with opened months, the newest first.
  const years = [
    ...new Set(history.data?.months.map((entry) => Number(entry.month.slice(0, 4)))),
  ].sort((a, b) => b - a);
  const valid = isValidPeriod(period);
  const query = useQuery({ ...summaryQueryOptions(period), enabled: valid });
  const summary = query.data;
  const label =
    summary && summary.months.length > 0
      ? formatMonthRange(summary.months[0]!.month, summary.months.at(-1)!.month)
      : '';

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Resumen</h1>
      <PeriodPicker period={period} years={years} onChange={onPeriodChange} />
      {!valid && (
        <p className="text-muted-foreground" role="status">
          Elige de 1 a {MAX_SUMMARY_MONTHS} meses, y que el último no sea anterior al primero.
        </p>
      )}
      {valid && query.isPending && <p className="text-muted-foreground">Cargando…</p>}
      {valid && query.isError && (
        <p className="text-muted-foreground" role="status">
          {query.error instanceof ApiError && query.error.code === 'REPORT_NOT_FOUND'
            ? 'No hay meses abiertos en ese periodo.'
            : errorMessage(query.error)}
        </p>
      )}
      {summary && (
        <>
          <p className="text-muted-foreground">
            {label}
            {summary.months.some((month) => month.status === 'OPEN') &&
              ': un mes sigue abierto, sus cifras pueden cambiar.'}
          </p>
          <FileActions fetchFile={() => fetchSummaryPdf(period)} title={`Resumen ${label}`} />
          <Totals summary={summary} />
          <div className="grid gap-4 lg:grid-cols-2">
            <MonthByMonth summary={summary} />
            <ByType summary={summary} />
            <Fees summary={summary} />
            <Arrears summary={summary} />
          </div>
        </>
      )}
    </div>
  );
}
