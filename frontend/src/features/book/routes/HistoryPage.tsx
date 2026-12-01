import { CaretRightIcon, ChartBarIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { MenuEntry, MenuList } from '@/components/MenuList';
import { MonthStatusBadge } from '@/components/MonthStatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatMoney, formatMonth } from '@/lib/format';
import { historyQueryOptions } from '../api';
import { ExportCsvCard } from '../components/ExportCsvCard';
import { ReportRangeCard } from '../components/ReportRangeCard';

/**
 * Every month since the books started, newest first. A closed month shows the figures frozen
 * when it was closed; an open one, its live figures. Each opens its book.
 */
export function HistoryPage() {
  const history = useQuery(historyQueryOptions);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Histórico</h1>
      {history.isSuccess && history.data.months.length > 0 && (
        <MenuList>
          <MenuEntry
            to="/history/summary"
            icon={<ChartBarIcon />}
            title="Resumen del año"
            description="Gráficas de ingresos, egresos, cuotas y atrasos"
          />
        </MenuList>
      )}
      {history.isPending && <p className="text-xs/relaxed text-muted-foreground">Cargando…</p>}
      {history.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs/relaxed text-muted-foreground">No se pudo cargar el histórico.</p>
          <Button variant="outline" size="sm" onClick={() => void history.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {history.isSuccess && history.data.months.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Todavía no hay meses</CardTitle>
            <CardDescription>
              {history.data.reportingStarted
                ? 'Aparecen aquí en cuanto se abre el primero.'
                : 'Primero el superadmin captura el inicio de la contabilidad.'}
            </CardDescription>
          </CardHeader>
        </Card>
      )}
      {history.isSuccess && history.data.months.length > 0 && (
        <Card>
          <CardContent>
            <ul aria-label="Meses" className="divide-y">
              {history.data.months.map((entry) => (
                <li key={entry.month}>
                  <Link
                    to="/book/$month"
                    params={{ month: entry.month }}
                    className="flex items-center gap-3 py-2.5"
                  >
                    <span className="flex flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium first-letter:uppercase">
                          {formatMonth(entry.month)}
                        </span>
                        <MonthStatusBadge status={entry.canClose ? 'TO_CLOSE' : entry.status} />
                        {/* Before the platform: the building's history, from its paper sheets. */}
                        {entry.historical && <Badge variant="outline">Historial</Badge>}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        + {formatMoney(entry.income)} · − {formatMoney(entry.expense)}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block font-medium">{formatMoney(entry.closingBalance)}</span>
                      <span className="text-muted-foreground">
                        {entry.status === 'OPEN' ? 'saldo actual' : 'saldo final'}
                      </span>
                    </span>
                    <CaretRightIcon className="text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {history.isSuccess && history.data.months.length > 0 && (
        <>
          <ReportRangeCard months={history.data.months} />
          <ExportCsvCard months={history.data.months} />
        </>
      )}
    </div>
  );
}
