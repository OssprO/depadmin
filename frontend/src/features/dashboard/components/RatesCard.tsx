import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatMoney } from '@/lib/format';
import { Widget } from './Widget';

/** The rates in force this month: the fee, a cleaning visit and a week of garbage. */
export function RatesCard() {
  return (
    <Widget name="rates" title="Tarifas vigentes">
      {(rates) => (
        <Card size="sm" role="region" aria-labelledby="rates">
          <CardHeader>
            <CardTitle>
              <h2 id="rates">Tarifas vigentes</h2>
            </CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" render={<Link to="/parameters" />}>
                Ver parámetros
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1">
              <dt className="text-muted-foreground">Cuota mensual</dt>
              <dd className="text-right tabular-nums">{formatMoney(rates.maintenanceFee)}</dd>
              <dt className="text-muted-foreground">Limpieza, por visita</dt>
              <dd className="text-right tabular-nums">{formatMoney(rates.cleaningPerVisit)}</dd>
              <dt className="text-muted-foreground">Basura, por semana</dt>
              <dd className="text-right tabular-nums">{formatMoney(rates.garbageWeekly)}</dd>
            </dl>
          </CardContent>
        </Card>
      )}
    </Widget>
  );
}
