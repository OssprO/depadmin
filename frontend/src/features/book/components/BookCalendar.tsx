import type { Movement } from '@depadmin/shared';
import { MonthGrid } from '@/components/MonthGrid';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatLocalDate, formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isIncome } from '../labels';

interface BookCalendarProps {
  /** "YYYY-MM". */
  readonly month: string;
  /** "YYYY-MM-DD". */
  readonly today: string;
  /** The month's rows under the other filters (depto, type, text), not the day's. */
  readonly movements: readonly Movement[];
  /** The day tapped, if any. */
  readonly day: number | undefined;
  readonly onDayChange: (day: number | undefined) => void;
}

const plural = (count: number) => (count === 1 ? '1 movimiento' : `${count} movimientos`);

/**
 * The book's month as a grid of days (phase 30a): a mark on each day with rows, solid for
 * money in and striped for money out, so color is never the only clue. Tapping a day
 * narrows the list to it; tapping it again shows the whole month.
 */
export function BookCalendar({ month, today, movements, day, onDayChange }: BookCalendarProps) {
  const byDay = new Map<string, Movement[]>();
  for (const movement of movements) {
    byDay.set(movement.date, [...(byDay.get(movement.date) ?? []), movement]);
  }

  return (
    <Card size="sm" role="region" aria-label="Calendario del mes">
      <CardHeader>
        <CardTitle>
          <h2>Calendario del mes</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <MonthGrid month={month} caption={formatMonth(month)} today={today}>
          {(date, isToday) => {
            const rows = byDay.get(date) ?? [];
            const number = Number(date.slice(8));
            const income = rows.some((row) => isIncome(row.category));
            const expense = rows.some((row) => !isIncome(row.category));
            if (rows.length === 0) {
              return (
                <span
                  className={cn(
                    'block p-0.5 text-xs text-muted-foreground tabular-nums',
                    isToday && 'font-bold text-foreground',
                  )}
                >
                  {number}
                </span>
              );
            }
            const kinds = [income && 'entradas', expense && 'salidas'].filter(Boolean).join(' y ');
            return (
              <button
                type="button"
                aria-pressed={day === number}
                aria-label={`${formatLocalDate(date)}: ${plural(rows.length)}, con ${kinds}`}
                onClick={() => onDayChange(day === number ? undefined : number)}
                className={cn(
                  'flex size-full min-h-13 flex-col items-center gap-1 p-0.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                  day === number && 'bg-primary text-primary-foreground hover:bg-primary/90',
                )}
              >
                <span className={cn('text-xs tabular-nums', isToday && 'font-bold')}>{number}</span>
                <span aria-hidden className="flex flex-col items-center gap-0.5">
                  {income && <span data-mark="in" className="h-1 w-4 bg-income" />}
                  {expense && <span data-mark="out" className="bg-hatch-expense h-1 w-4" />}
                </span>
              </button>
            );
          }}
        </MonthGrid>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="flex gap-3">
            <span className="flex items-center gap-1">
              <span aria-hidden className="h-1 w-4 bg-income" /> Entradas
            </span>
            <span className="flex items-center gap-1">
              <span aria-hidden className="bg-hatch-expense h-1 w-4" /> Salidas
            </span>
          </p>
          {day !== undefined && (
            <Button variant="ghost" size="sm" onClick={() => onDayChange(undefined)}>
              Ver todo el mes
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
