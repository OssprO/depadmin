import type { Dashboard } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dashboardQueryOptions } from '../api';

type WidgetName = Exclude<keyof Dashboard, 'today' | 'month' | 'audience'>;
type DataOf<K extends WidgetName> = Extract<NonNullable<Dashboard[K]>, { ok: true }>['data'];

/**
 * One widget of the home: its figures to `children`, or a card saying they could not be
 * read, with a retry. Nothing while the home loads, nor when the widget is not for this
 * account. One widget failing never hides the others (phase 41).
 */
export function Widget<K extends WidgetName>({
  name,
  title,
  children,
}: {
  name: K;
  /** What the failure card calls it. */
  title: string;
  /** With the home, and when it was read (for «hace 5 h»). */
  children: (data: DataOf<K>, dashboard: Dashboard, readAt: number) => ReactNode;
}) {
  const dashboard = useQuery(dashboardQueryOptions);
  if (!dashboard.isSuccess) return null;
  const widget = dashboard.data[name];
  if (widget === null) return null;
  if (!widget.ok) {
    return (
      <Card size="sm" role="region" aria-label={title}>
        <CardHeader>
          <CardTitle>
            <h2>{title}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <p className="text-xs/relaxed text-muted-foreground">No se pudo cargar.</p>
          <Button variant="outline" size="sm" onClick={() => void dashboard.refetch()}>
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }
  return children(widget.data, dashboard.data, dashboard.dataUpdatedAt);
}
