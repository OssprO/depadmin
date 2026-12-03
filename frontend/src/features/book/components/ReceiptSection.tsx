import type { Movement, ReceiptIssueState } from '@depadmin/shared';
import { SealCheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import { Button } from '@/components/ui/button';
import { ReceiptActions } from '@/features/accounts/components/AccountDocuments';
import { folioLabel } from '@/features/accounts/api';
import { errorMessage } from '@/lib/error-messages';
import { useIssueReceipt } from '../api';

const STATE_TEXT: Record<ReceiptIssueState, string> = {
  NOT_ISSUED: 'Sin emitir: el recibo dice «SIN EMITIR» hasta que lo emita la administración.',
  ISSUED: 'Emitido: el recibo lleva su código QR para verificarlo.',
  CHANGED:
    'El pago cambió después de emitir su recibo: el recibo dice «SIN EMITIR» hasta que se emita de nuevo.',
};

/**
 * A payment's receipt (phase 32, ADR-0044): whether it was issued, «Emitir recibo» for the
 * month's administrator, and the PDF to download or share. Issuing asks first: it goes to
 * the audit log under the administrator's depto.
 */
export function ReceiptSection({
  movement,
  canIssue,
}: {
  movement: Movement & { receiptNumber: number };
  /** The caller administers the month (`canIssueReceipts`). */
  canIssue: boolean;
}) {
  const issue = useIssueReceipt();
  const [confirming, setConfirming] = useState(false);
  const state = movement.receiptIssue ?? 'NOT_ISSUED';
  const folio = folioLabel(movement.receiptNumber);
  return (
    <section aria-label="Recibo" className="flex flex-col gap-2">
      <p className="flex items-start gap-2 text-muted-foreground">
        {state === 'ISSUED' && <SealCheckIcon className="mt-0.5 shrink-0" aria-hidden />}
        <span>
          Recibo folio {folio}. {STATE_TEXT[state]}
        </span>
      </p>
      {canIssue && state !== 'ISSUED' && !confirming && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setConfirming(true)}
        >
          <SealCheckIcon /> Emitir recibo
        </Button>
      )}
      {confirming && (
        <div role="group" aria-label="Confirmar la emisión" className="flex flex-col gap-2">
          <p>
            ¿Emitir el recibo folio {folio}? Confirmas que la administración recibió este pago;
            queda en la bitácora a nombre de tu depto.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={issue.isPending}
              onClick={() => issue.mutate(movement.id, { onSuccess: () => setConfirming(false) })}
            >
              {issue.isPending ? 'Emitiendo…' : 'Sí, emitir'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={issue.isPending}
              onClick={() => {
                issue.reset();
                setConfirming(false);
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
      <FormError message={issue.isError ? errorMessage(issue.error) : null} />
      <ReceiptActions id={movement.id} folio={movement.receiptNumber} />
    </section>
  );
}
