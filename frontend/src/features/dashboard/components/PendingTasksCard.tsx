import type { MonthlyReport, TemporaryDelegation } from '@depadmin/shared';
import {
  CaretRightIcon,
  CheckSquareIcon,
  LockKeyIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  UserSwitchIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { historyQueryOptions, monthQueryOptions } from '@/features/book/api';
import { pendingVotesQueryOptions, reformsToApplyQueryOptions } from '@/features/governance/api';
import { reformLink } from '@/features/governance/paths';
import { FormError } from '@/components/FormError';
import { Button } from '@/components/ui/button';
import {
  currentShiftQueryOptions,
  temporaryDelegationQueryOptions,
  useCoverStep,
} from '@/features/shifts/api';
import { errorMessage } from '@/lib/error-messages';
import { coverDays } from '@/features/shifts/cover';
import {
  addMonths,
  buildingToday,
  formatFullDate,
  formatMonth,
  formatMonthRange,
} from '@/lib/format';

/** The weeks of a month the caller should confirm: none unless they can write it. */
function pendingGarbage(report: MonthlyReport | undefined): number {
  if (!report?.canWrite) return 0;
  return report.garbageWeeks.filter((week) => week.status === 'PENDING').length;
}

function confirmGarbage(weeks: number): string {
  return weeks === 1 ? 'Confirmar 1 semana de basura' : `Confirmar ${weeks} semanas de basura`;
}

/**
 * What the caller should do now: close the months that are over (the outgoing owner in the
 * handover, or the superadmin), confirm the pending garbage weeks, of this month and of the
 * one before while it is open, and assign who covers a shift whose depto is inactive (the
 * outgoing owner in the handover, or the superadmin; ADR-0035), and vote on the reforms the
 * depto has not voted on, and apply the parameter changes approved (ADR-0038). Nothing shows when there is nothing to do.
 */
export function PendingTasksCard() {
  const thisMonth = buildingToday().slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);
  const history = useQuery(historyQueryOptions);
  const current = useQuery(monthQueryOptions(thisMonth));
  // A week is asked for from the Sunday after its Saturday (phase 36), so when the month ends
  // on a Saturday its last week shows up on the 1st, in the month before.
  const lastMonthOpen =
    history.data?.months.some((entry) => entry.month === lastMonth && entry.status === 'OPEN') ??
    false;
  const previous = useQuery({ ...monthQueryOptions(lastMonth), enabled: lastMonthOpen });
  const shift = useQuery(currentShiftQueryOptions);
  const uncovered = shift.data
    ? [shift.data.current, shift.data.next].find(
        (month) => month.canDelegate && month.responsibleUnits.length === 0,
      )
    : undefined;

  // A request to cover the administration, for the depto asked (ADR-0045).
  const cover = useQuery(temporaryDelegationQueryOptions).data?.current;
  const askedToCover = cover?.actions.accept ? cover : undefined;

  const votes = useQuery(pendingVotesQueryOptions).data ?? [];
  const toApply = useQuery(reformsToApplyQueryOptions).data ?? [];

  const toClose = history.data?.months.filter((entry) => entry.canClose).reverse() ?? [];
  const earlierGarbage = lastMonthOpen ? pendingGarbage(previous.data) : 0;
  const garbage = pendingGarbage(current.data);
  if (
    toClose.length === 0 &&
    earlierGarbage === 0 &&
    garbage === 0 &&
    !uncovered &&
    !askedToCover &&
    votes.length === 0 &&
    toApply.length === 0
  ) {
    return null;
  }

  return (
    <Card size="sm" role="region" aria-labelledby="pending-tasks">
      <CardHeader>
        <CardTitle>
          <h2 id="pending-tasks">Pendientes</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {askedToCover && <CoverRequestTask cover={askedToCover} />}
          {toClose.map((entry) => (
            <Task key={entry.month} month={entry.month} icon={<LockKeyIcon />}>
              Cerrar {formatMonth(entry.month)}
            </Task>
          ))}
          {earlierGarbage > 0 && (
            <Task month={lastMonth} icon={<TrashIcon />}>
              {confirmGarbage(earlierGarbage)} de {formatMonth(lastMonth)}
            </Task>
          )}
          {garbage > 0 && (
            <Task month={thisMonth} icon={<TrashIcon />}>
              {confirmGarbage(garbage)}
            </Task>
          )}
          {votes.map((reform) => (
            <li key={reform.id}>
              <Link {...reformLink(reform)} className={TASK_CLASSES}>
                <CheckSquareIcon />
                <span className="flex-1 font-medium">
                  Votar la reforma «{reform.title}», hasta el {formatFullDate(reform.closesOn)}
                </span>
                <CaretRightIcon className="text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
          {toApply.map((reform) => (
            <li key={reform.id}>
              <Link
                to="/parameters/reforms/$id"
                params={{ id: reform.id }}
                className={TASK_CLASSES}
              >
                <SlidersHorizontalIcon />
                <span className="flex-1 font-medium">Aplicar «{reform.title}»</span>
                <CaretRightIcon className="text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
          {uncovered && (
            <li>
              <Link to="/shifts" className={TASK_CLASSES}>
                <UserSwitchIcon />
                <span className="flex-1 font-medium">
                  Elegir quién cubre{' '}
                  {formatMonthRange(uncovered.period.start, uncovered.period.end)}
                </span>
                <CaretRightIcon className="text-muted-foreground" aria-hidden />
              </Link>
            </li>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}

/** A request to cover the administration, answered right here (ADR-0045). */
function CoverRequestTask({ cover }: { cover: TemporaryDelegation }) {
  const step = useCoverStep();
  const answer = (kind: 'accept' | 'reject') => step.mutate({ id: cover.id, step: kind });
  return (
    <li className="flex flex-col gap-2 py-2">
      <p className="flex items-start gap-3 [&>svg]:size-5">
        <UserSwitchIcon className="shrink-0" />
        <span className="flex-1 font-medium">
          Depto {cover.administratorUnit} te pide cubrir la administración {coverDays(cover)}
        </span>
      </p>
      <div className="flex gap-2 pl-8">
        <Button size="sm" disabled={step.isPending} onClick={() => answer('accept')}>
          Aceptar
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={step.isPending}
          onClick={() => answer('reject')}
        >
          Rechazar
        </Button>
      </div>
      <FormError message={step.isError ? errorMessage(step.error) : null} />
    </li>
  );
}

const TASK_CLASSES = 'flex items-center gap-3 py-2 [&>svg:first-child]:size-5';

function Task({ month, icon, children }: { month: string; icon: ReactNode; children: ReactNode }) {
  return (
    <li>
      <Link to="/book/$month" params={{ month }} className={TASK_CLASSES}>
        {icon}
        <span className="flex-1 font-medium">{children}</span>
        <CaretRightIcon className="text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
