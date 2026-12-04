import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatMoney, formatShortDate } from '@/lib/format';
import { Widget } from './Widget';

/** The year's three biggest other expenses, as the summary picks them (phase 41). */
export function BiggestExpensesCard() {
  return (
    <Widget name="biggestExpenses" title="Mayores gastos del año">
      {({ year, rows }) => (
        <Card size="sm" role="region" aria-labelledby="biggest-expenses">
          <CardHeader>
            <CardTitle>
              <h2 id="biggest-expenses">Mayores gastos de {year}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <p className="text-muted-foreground">Ningún otro egreso este año.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {rows.map((row, index) => (
                  <li key={index} className="flex items-baseline gap-2">
                    <span className="w-14 shrink-0 text-muted-foreground tabular-nums">
                      {formatShortDate(row.date)}
                    </span>
                    <span className="flex-1">{row.description ?? 'Sin descripción'}</span>
                    <span className="tabular-nums">{formatMoney(row.amount)}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}
    </Widget>
  );
}
