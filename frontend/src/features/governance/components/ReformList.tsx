import type { ReformSummary } from '@depadmin/shared';
import { CaretRightIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { formatFullDate, formatMonth } from '@/lib/format';
import { reformLink } from '../paths';
import { ReformStatusBadge } from './ReformStatusBadge';

/** What a reform's line says under its title. */
function progressOf(reform: ReformSummary): string {
  const { tally } = reform;
  if (reform.status === 'VOTING' && reform.closesOn) {
    return `${tally.inFavor} a favor · ${tally.against} en contra · se vota hasta el ${formatFullDate(reform.closesOn)}`;
  }
  if (reform.status === 'DRAFT') return 'Solo tú lo ves hasta que lo publiques';
  if (reform.status === 'OUTDATED') return 'Otra reforma se aprobó antes';
  if (reform.status === 'APPROVED' && reform.target === 'PARAMETER') {
    return reform.appliedFrom
      ? `Aplicada desde ${formatMonth(reform.appliedFrom)}`
      : 'Aprobada: falta aplicarla';
  }
  return `${tally.inFavor} a favor · ${tally.against} en contra`;
}

/** Reforms, each to open: of a document, or of the parameters. */
export function ReformList({ reforms }: { reforms: readonly ReformSummary[] }) {
  return (
    <ul className="divide-y">
      {reforms.map((reform) => (
        <li key={reform.id}>
          <Link {...reformLink(reform)} className="flex items-center gap-3 py-2">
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
  );
}
