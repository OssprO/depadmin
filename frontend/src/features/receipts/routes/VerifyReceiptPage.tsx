import type { ReceiptVerification } from '@depadmin/shared';
import { CheckCircleIcon, WarningCircleIcon, XCircleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Brand } from '@/components/Brand';
import { FormError } from '@/components/FormError';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { folioLabel } from '@/features/accounts/api';
import { errorMessage } from '@/lib/error-messages';
import { formatDay, formatFullDate, formatMoney, formatTime } from '@/lib/format';
import { receiptVerificationQuery } from '../api';

function Verdict({ result }: { result: ReceiptVerification }) {
  switch (result.status) {
    case 'VALID':
      return (
        <div role="status" className="flex flex-col gap-3">
          <p className="flex items-start gap-2 font-medium">
            <CheckCircleIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
            Recibo auténtico
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">Folio</dt>
            <dd className="tabular-nums">{folioLabel(result.folio)}</dd>
            <dt className="text-muted-foreground">Pago del</dt>
            <dd>{formatFullDate(result.date)}</dd>
            <dt className="text-muted-foreground">Importe</dt>
            <dd className="tabular-nums">{formatMoney(result.amount)}</dd>
            <dt className="text-muted-foreground">Emitido</dt>
            <dd className="first-letter:uppercase">
              {formatDay(result.issuedAt)}, {formatTime(result.issuedAt)}
            </dd>
          </dl>
          <p className="text-muted-foreground">
            Compara estos datos con tu recibo: si coinciden, lo emitió la administración en turno
            del edificio y dice lo mismo que el libro.
          </p>
        </div>
      );
    case 'CHANGED':
      return (
        <p role="status" className="flex items-start gap-2">
          <WarningCircleIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            El recibo folio {folioLabel(result.folio)} se emitió, pero el pago se corrigió después:
            este papel ya no dice lo mismo que el libro. Pide el recibo vigente a la administración.
          </span>
        </p>
      );
    case 'CANCELLED':
      return (
        <p role="status" className="flex items-start gap-2">
          <XCircleIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            El recibo folio {folioLabel(result.folio)} se emitió, pero su pago se quitó del libro:
            ya no vale.
          </span>
        </p>
      );
    case 'NOT_VALID':
      return (
        <p role="status" className="flex items-start gap-2">
          <XCircleIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            No encontramos un recibo emitido con este código. Revisa que el código QR sea el del
            recibo original; si lo escaneaste de un papel alterado, no coincidirá.
          </span>
        </p>
      );
  }
}

/**
 * Where a receipt's QR code leads (`/verificar/<folio>/<fingerprint>`, ADR-0044): public, so
 * a tenant or anyone holding the paper can check it without an account. It shows the
 * receipt's date and amount, never who paid.
 */
export function VerifyReceiptPage({ folio, code }: { folio: number; code: string }) {
  const verification = useQuery(receiptVerificationQuery(folio, code));
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <Brand />
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Verificar un recibo</h1>
          </CardTitle>
          <CardDescription>Recibos de pago del edificio, emitidos con DepAdmin.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {verification.isPending && <p className="text-muted-foreground">Verificando…</p>}
          {verification.isError && <FormError message={errorMessage(verification.error)} />}
          {verification.data && <Verdict result={verification.data} />}
        </CardContent>
      </Card>
    </main>
  );
}
