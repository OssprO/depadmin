import type { DocumentKind } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { reformsQueryOptions } from '../api';
import { ReformList } from './ReformList';
import { ReformSheet } from './ReformSheet';

/**
 * A document's reforms (ADR-0038): proposed by the shift administrator, voted by the owners;
 * six of the ten deptos in favor make it the next version.
 */
export function ReformsCard({ kind, baseText }: { kind: DocumentKind; baseText: string }) {
  const titleId = useId();
  const query = useQuery(reformsQueryOptions(kind));
  const data = query.data;

  return (
    <Card size="sm" role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>Reformas</CardTitle>
        <CardDescription>
          El texto cambia por votación: lo propone el administrador en turno y lo votan los dueños,
          un voto por depto.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {query.isPending && <p className="text-muted-foreground">Cargando…</p>}
        {query.isError && <p className="text-muted-foreground">No se pudieron cargar.</p>}
        {data && data.reforms.length === 0 && (
          <p className="text-muted-foreground">Todavía no hay reformas.</p>
        )}
        {data && data.reforms.length > 0 && <ReformList reforms={data.reforms} />}
        {data?.canPropose && (
          <div>
            <ReformSheet kind={kind} baseText={baseText} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
