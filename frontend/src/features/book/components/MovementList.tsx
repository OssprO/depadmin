import type { Movement } from '@depadmin/shared';
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BroomIcon,
  PaperclipIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatLocalDate, formatMoney, formatWeek } from '@/lib/format';
import { folioLabel } from '@/features/accounts/api';
import { cn } from '@/lib/utils';
import { describeCoverage, isIncome, movementTitle, PAYMENT_METHOD_LABELS } from '../labels';

const ICONS = {
  UNIT_PAYMENT: ArrowDownLeftIcon,
  OTHER_INCOME: ArrowDownLeftIcon,
  GARBAGE: TrashIcon,
  CLEANING: BroomIcon,
  OTHER_EXPENSE: ArrowUpRightIcon,
} as const;

function byDay(movements: readonly Movement[]) {
  const days: { date: string; movements: Movement[] }[] = [];
  for (const movement of movements) {
    const last = days.at(-1);
    if (last?.date === movement.date) last.movements.push(movement);
    else days.push({ date: movement.date, movements: [movement] });
  }
  return days;
}

interface MovementListProps {
  readonly movements: readonly Movement[];
  /** Set when the rows can be edited: tapping one opens it. */
  readonly onSelect?: ((movement: Movement) => void) | undefined;
  /**
   * When they cannot: tapping one with files shows them (ADR-0036), and tapping a payment
   * shows its receipt (ADR-0044).
   */
  readonly onShowAttachments?: ((movement: Movement) => void) | undefined;
  /** Says which payments' receipts are not issued: for the month's administrator. */
  readonly showReceiptIssue?: boolean;
  /** What each payment covered. Off for the history, which keeps no accounts. */
  readonly showCoverage?: boolean;
  /** What to say when there is nothing to list (e.g. no row meets the filters). */
  readonly empty?: string | undefined;
}

/** The month's rows, grouped by day, as the report will list them. */
export function MovementList({
  movements,
  onSelect,
  onShowAttachments,
  showCoverage = true,
  showReceiptIssue = false,
  empty = 'Sin movimientos todavía.',
}: MovementListProps) {
  if (movements.length === 0) {
    return <p className="text-xs/relaxed text-muted-foreground">{empty}</p>;
  }
  return byDay(movements).map((day) => (
    <Card key={day.date} size="sm">
      <CardHeader>
        <CardTitle>
          <h2 className="first-letter:uppercase">{formatLocalDate(day.date)}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {day.movements.map((movement) => {
            const Icon = ICONS[movement.category];
            const income = isIncome(movement.category);
            const folio =
              movement.receiptNumber === null
                ? null
                : `folio ${folioLabel(movement.receiptNumber)}`;
            const detail =
              [
                showCoverage ? describeCoverage(movement) : null,
                folio,
                movement.paymentMethod &&
                  PAYMENT_METHOD_LABELS[movement.paymentMethod].toLowerCase(),
                showReceiptIssue &&
                  movement.receiptIssue !== null &&
                  movement.receiptIssue !== 'ISSUED' &&
                  'recibo sin emitir',
              ]
                .filter(Boolean)
                .join(' · ') ||
              (movement.week && `semana ${formatWeek(movement.week)}`);
            // A payment's observations, which the report prints for its depto.
            const notes = movement.category === 'UNIT_PAYMENT' ? movement.description : null;
            const files = movement.attachments.length;
            const content = (
              <>
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex flex-1 flex-col text-left">
                  <span className="font-medium">{movementTitle(movement)}</span>
                  {detail && <span className="text-muted-foreground">{detail}</span>}
                  {notes && <span className="text-muted-foreground italic">{notes}</span>}
                </span>
                {files > 0 && (
                  <span className="flex items-center gap-0.5 text-muted-foreground">
                    <PaperclipIcon className="size-4" aria-hidden />
                    <span aria-hidden>{files}</span>
                    <span className="sr-only">
                      {files === 1 ? ', con 1 comprobante' : `, con ${files} comprobantes`}
                    </span>
                  </span>
                )}
                <span className={cn('tabular-nums', income && 'font-medium')}>
                  {income ? '+' : '−'} {formatMoney(movement.amount)}
                </span>
              </>
            );
            const viewable = files > 0 || movement.receiptNumber !== null;
            const open = onSelect ?? (viewable ? onShowAttachments : undefined);
            return (
              <li
                key={movement.id}
                // Money in or out at a glance: an accent on the right edge, the text unchanged.
                data-direction={income ? 'in' : 'out'}
                className={cn('border-r-4 pr-2', income ? 'border-r-income' : 'border-r-expense')}
              >
                {open ? (
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 py-2.5"
                    onClick={() => open(movement)}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 py-2.5">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  ));
}
