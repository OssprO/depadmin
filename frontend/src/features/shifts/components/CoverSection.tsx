import type { UnitNumberValue } from '@depadmin/shared';
import { UserSwitchIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FormError } from '@/components/FormError';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error-messages';
import { useCurrentUser } from '@/lib/use-session';
import { type CoverStep, temporaryDelegationQueryOptions, useCoverStep } from '../api';
import { describeCover } from '../cover';
import { RequestCoverSheet } from './RequestCoverSheet';

/** What «Terminar» says, by who presses it. */
const END_LABELS = {
  ADMINISTRATOR: 'Retomar la administración',
  DELEGATE: 'Devolver la administración',
  SUPERADMIN: 'Terminar la cobertura',
} as const;

/**
 * The current period's temporary delegation (phase 35, ADR-0045), on Inicio and Turnos:
 * who covers and until when, and the caller's buttons: ask for one, answer it, withdraw it,
 * take the administration back or return it.
 */
export function CoverSection({
  answerElsewhere = false,
}: {
  /** On Inicio the request is answered in «Pendientes», next to it. */
  answerElsewhere?: boolean;
}) {
  const user = useCurrentUser();
  const view = useQuery(temporaryDelegationQueryOptions);
  const step = useCoverStep();
  if (!view.data) return null;
  const { current, canRequest, lastDay } = view.data;
  const run = (kind: CoverStep) => current && step.mutate({ id: current.id, step: kind });
  const ender =
    user.role === 'SUPERADMIN'
      ? 'SUPERADMIN'
      : current && user.unit === current.administratorUnit
        ? 'ADMINISTRATOR'
        : 'DELEGATE';

  if (!current) {
    return canRequest && lastDay && user.unit ? (
      <RequestCoverSheet
        view={{ ...view.data, lastDay }}
        administratorUnit={user.unit as UnitNumberValue}
      />
    ) : null;
  }
  const { actions } = current;
  const answers = actions.accept && !answerElsewhere;
  return (
    <section aria-label="Cobertura temporal" className="flex flex-col gap-2">
      <p className="flex items-start gap-2">
        <UserSwitchIcon className="mt-0.5 shrink-0" aria-hidden />
        <span>{describeCover(current)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {answers && (
          <Button size="sm" disabled={step.isPending} onClick={() => run('accept')}>
            Aceptar
          </Button>
        )}
        {answers && actions.reject && (
          <Button
            size="sm"
            variant="outline"
            disabled={step.isPending}
            onClick={() => run('reject')}
          >
            Rechazar
          </Button>
        )}
        {actions.withdraw && (
          <Button
            size="sm"
            variant="outline"
            disabled={step.isPending}
            onClick={() => run('withdraw')}
          >
            Retirar la solicitud
          </Button>
        )}
        {actions.end && (
          <Button size="sm" variant="outline" disabled={step.isPending} onClick={() => run('end')}>
            {END_LABELS[ender]}
          </Button>
        )}
      </div>
      <FormError message={step.isError ? errorMessage(step.error) : null} />
    </section>
  );
}
