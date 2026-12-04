import { CaretRightIcon } from '@phosphor-icons/react';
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
import { formatMoney, formatMonthName } from '@/lib/format';
import { Widget } from './Widget';

/**
 * This month's collection (phase 41): how many deptos are up to date (nothing owed from
 * earlier months, so this month's fee is not late yet), how much of the month's fees came
 * in, and who owes, largest debt first. Everyone sees it (spec 5: full read access).
 */
export function CollectionCard() {
  return (
    <Widget name="collection" title="Cobranza">
      {(collection) => {
        const month = formatMonthName(collection.month);
        return (
          <Card size="sm" role="region" aria-labelledby="collection">
            <CardHeader>
              <CardTitle>
                <h2 id="collection">Cobranza</h2>
              </CardTitle>
              <CardDescription>Al corriente: sin adeudo de meses anteriores.</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" render={<Link to="/accounts" />}>
                  Ver todos
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p>
                <span className="font-heading text-2xl font-bold tabular-nums">
                  {collection.upToDate} de {collection.units}
                </span>{' '}
                deptos al corriente
              </p>
              {collection.fees && (
                <div className="flex flex-col gap-1">
                  <span className="flex justify-between gap-2 text-muted-foreground">
                    <span className="first-letter:uppercase">Cuotas de {month}</span>
                    <span className="tabular-nums">
                      {formatMoney(collection.fees.paid)} de {formatMoney(collection.fees.charged)}
                    </span>
                  </span>
                  <ShareBar
                    label={`Cuotas de ${month}: cobrado ${formatMoney(collection.fees.paid)} de ${formatMoney(collection.fees.charged)}`}
                    total={collection.fees.charged}
                    parts={[
                      { value: collection.fees.paid, className: 'bg-income' },
                      { value: collection.fees.owed, className: 'bg-hatch-expense' },
                    ]}
                  />
                </div>
              )}
              {collection.owing.length > 0 ? (
                <ul className="divide-y border-t">
                  {collection.owing.map((row) => (
                    <li key={row.unit}>
                      <Link
                        to="/accounts/$unit"
                        params={{ unit: row.unit }}
                        className="flex items-center gap-3 py-2"
                      >
                        <span className="flex-1">Depto {row.unit}</span>
                        <span className="flex flex-col items-end">
                          <span className="text-destructive tabular-nums">
                            debe {formatMoney(row.outstanding)}
                          </span>
                          {row.overdue > 0 && (
                            <span className="text-muted-foreground tabular-nums">
                              {formatMoney(row.overdue)} de antes
                            </span>
                          )}
                        </span>
                        <CaretRightIcon className="text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Nadie debe nada.</p>
              )}
            </CardContent>
          </Card>
        );
      }}
    </Widget>
  );
}
