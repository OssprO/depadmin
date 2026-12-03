import type { LegalDocument, PendingLegalDocument } from '@depadmin/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FormError } from '@/components/FormError';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DocumentText } from '@/features/governance/components/DocumentText';
import { TextDiff } from '@/features/governance/components/TextDiff';
import { errorMessage } from '@/lib/error-messages';
import { useSessionStore } from '@/lib/use-session';
import { termsStatusQueryOptions, useAcceptTerms } from '../api';
import { LEGAL_TITLES } from '../labels';
import { publishedOn } from '../text';

/** What «Acepto» accepts, as said in a sentence. */
const ACCEPTING: Record<LegalDocument, string> = {
  TERMS_OF_USE: 'los términos de uso',
  PRIVACY_NOTICE: 'el aviso de privacidad',
};

/** One document to accept: in full, or, accepted before, what changed since. */
function PendingDocument({ pending }: { pending: PendingLegalDocument }) {
  const { current, accepted } = pending;
  const [changes, setChanges] = useState(accepted !== null);
  const id = `legal-${current.document}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 id={id}>{LEGAL_TITLES[current.document]}</h2>
        </CardTitle>
        <CardDescription>
          Versión {current.number} · {publishedOn(current)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {accepted && (
          <>
            <p className="text-sm">
              <span className="font-medium">Qué cambia: </span>
              {current.summary}
            </p>
            <div className="flex gap-2" role="group" aria-label="Cómo leerlo">
              <Button
                variant="outline"
                size="sm"
                aria-pressed={changes}
                onClick={() => setChanges(true)}
              >
                Cambios desde la versión {accepted.number}
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-pressed={!changes}
                onClick={() => setChanges(false)}
              >
                Texto completo
              </Button>
            </div>
          </>
        )}
        <section aria-labelledby={id}>
          {accepted && changes ? (
            <TextDiff before={accepted.text} after={current.text} />
          ) : (
            <DocumentText text={current.text} />
          )}
        </section>
      </CardContent>
    </Card>
  );
}

/**
 * Shown instead of every screen while the account has a version of the terms of use or of
 * the privacy notice to accept (phase 42, ADR-0042): the API answers nothing else until it
 * does. «No acepto» signs out; the account stays, and can accept later.
 */
export function AcceptTerms() {
  const session = useSessionStore();
  const queryClient = useQueryClient();
  const status = useQuery(termsStatusQueryOptions);
  const accept = useAcceptTerms();
  const [leaving, setLeaving] = useState(false);
  const pending = status.data?.pending;

  // Accepted meanwhile on another device: nothing left to ask.
  useEffect(() => {
    if (pending?.length === 0) session.setMustAcceptTerms(false);
  }, [pending, session]);

  const decline = async () => {
    setLeaving(true);
    await session.logout();
    queryClient.clear();
  };

  if (status.isPending) return <p className="text-muted-foreground">Cargando…</p>;
  if (status.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <FormError message={errorMessage(status.error)} />
        <Button variant="outline" onClick={() => void status.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (!pending || pending.length === 0) return null;

  const again = pending.some((document) => document.accepted !== null);
  const both = pending.length > 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-lg font-bold">
          {both
            ? 'Términos de uso y aviso de privacidad'
            : LEGAL_TITLES[pending[0]!.current.document]}
        </h1>
        <p className="text-sm/relaxed text-muted-foreground">
          {again
            ? `Hay ${both ? 'versiones nuevas' : 'una versión nueva'} desde la última vez que aceptaste. Revisa qué cambia y ${both ? 'acéptalas' : 'acéptala'} para seguir usando DepAdmin.`
            : 'Antes de usar DepAdmin, lee cómo se usa y qué pasa con tus datos. Para seguir, acéptalos.'}
        </p>
      </div>
      {pending.map((document) => (
        <PendingDocument key={document.current.document} pending={document} />
      ))}
      <div className="flex flex-col gap-3">
        <p className="text-sm/relaxed">
          Al tocar «Acepto» confirmas que leíste y aceptas{' '}
          {pending
            .map(({ current }) => `${ACCEPTING[current.document]} (versión ${current.number})`)
            .join(' y ')}
          .
        </p>
        <FormError message={accept.isError ? errorMessage(accept.error) : null} />
        <Button
          size="lg"
          disabled={accept.isPending || leaving}
          onClick={() =>
            accept.mutate(
              {
                versions: pending.map(({ current }) => ({
                  document: current.document,
                  number: current.number,
                })),
              },
              // A version published meanwhile: show it.
              { onError: () => void status.refetch() },
            )
          }
        >
          {accept.isPending ? 'Guardando…' : 'Acepto'}
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={accept.isPending || leaving}
          onClick={() => void decline()}
        >
          No acepto
        </Button>
        <p className="text-xs/relaxed text-muted-foreground">
          Si no los aceptas se cierra la sesión. Tu cuenta sigue igual, y puedes aceptarlos la
          próxima vez que entres.
        </p>
      </div>
    </div>
  );
}
