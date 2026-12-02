import type { ReactNode } from 'react';
import { daysOf, dayOfWeek } from '@/lib/format';
import { cn } from '@/lib/utils';

const WEEKDAYS = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['M', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
] as const;

/** The month as weeks of seven days, Monday first; null where the month has no day. */
function weeksOf(month: string): (string | null)[][] {
  const days = daysOf(month);
  const cells: (string | null)[] = [
    ...Array.from({ length: dayOfWeek(days[0]!) - 1 }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

interface MonthGridProps {
  /** "YYYY-MM". */
  readonly month: string;
  /** Names the table for screen readers, e.g. "diciembre 2026". */
  readonly caption: string;
  /** "YYYY-MM-DD", marked as the current date. */
  readonly today?: string;
  /** What goes in a day's cell: its number and its marks. */
  readonly children: (date: string, isToday: boolean) => ReactNode;
}

/**
 * A month as a table of days, Monday to Sunday (phase 29's activity calendar and phase 30's
 * book calendar). The cells' contents are the caller's; today is outlined and announced.
 */
export function MonthGrid({ month, caption, today, children }: MonthGridProps) {
  return (
    <table className="w-full table-fixed border-collapse text-center">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {WEEKDAYS.map(([short, long]) => (
            <th key={long} scope="col" className="pb-1 text-xs font-medium text-muted-foreground">
              <abbr title={long} className="no-underline">
                {short}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOf(month).map((week, index) => (
          <tr key={index}>
            {week.map((date, column) => {
              if (!date) return <td key={column} />;
              const isToday = date === today;
              return (
                <td
                  key={date}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'h-14 border border-border align-top',
                    isToday && 'outline-2 -outline-offset-2 outline-primary',
                  )}
                >
                  {children(date, isToday)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
