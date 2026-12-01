import type { DocumentKind, ReformSummary } from '@depadmin/shared';
import { CaretRightIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatFullDate } from '@/lib/format';
import { reformsQueryOptions } from '../api';
import { DOCUMENT_SLUGS } from '../labels';
import { ReformSheet } from './ReformSheet';
import { ReformStatusBadge } from './ReformStatusBadge';

/** What a reform's line says under its title. */
function progressOf(reform: ReformSummary): string {
  const { tally } = reform;
  if (reform.status === 'VOTING' && reform.closesOn) {
    return `${tally.inFavor} a favor · ${tally.against} en contra · se vota hasta el ${formatFullDate(reform.closesOn)}`;
  }
  if (reform.status === 'DRAFT') return 'Solo tú lo ves hasta que lo publiques';
  if (reform.status === 'OUTDATED') return 'Otra reforma se aprobó antes';
  return `${tally.inFavor} a favor · ${tally.against} en contra`;
}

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
        {data && data.reforms.length > 0 && (
          <ul className="divide-y">
            {data.reforms.map((reform) => (
              <li key={reform.id}>
                <Link
                  to="/rules/$slug/reforms/$id"
                  params={{ slug: DOCUMENT_SLUGS[kind], id: reform.id }}
                  className="flex items-center gap-3 py-2"
                >
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {reform.title}
                      <ReformStatusBadge status={reform.status} />
                    </span>
                    <span className="text-muted-foreground">{progressOf(reform)}</span>
                  </span>
                  <CaretRightIcon className="text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data?.canPropose && (
          <div>
            <ReformSheet kind={kind} baseText={baseText} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
