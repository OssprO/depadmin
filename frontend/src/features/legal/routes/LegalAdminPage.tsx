import { LEGAL_DOCUMENTS, type LegalAcceptance, type LegalDocument } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { FormError } from '@/components/FormError';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/lib/error-messages';
import { dayKey, formatShortDate } from '@/lib/format';
import { userLabel } from '@/lib/user-label';
import { legalAcceptancesQueryOptions, legalDocumentQueryOptions } from '../api';
import { PublishLegalSheet } from '../components/PublishLegalSheet';
import { LEGAL_SLUGS, LEGAL_TITLES } from '../labels';
import { publishedOn } from '../text';

function DocumentCard({ document }: { document: LegalDocument }) {
  const legal = useQuery(legalDocumentQueryOptions(document));
  const current = legal.data?.current ?? null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{LEGAL_TITLES[document]}</h2>
        </CardTitle>
        <CardDescription>
          {legal.isPending
            ? 'Cargando…'
            : current
              ? `Versión ${current.number}, ${publishedOn(current)}: ${current.summary}`
              : 'Sin publicar: nadie tiene que aceptarlo todavía.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        {legal.isError && <FormError message={errorMessage(legal.error)} />}
        {legal.isSuccess && <PublishLegalSheet document={document} current={current} />}
        {current && (
          <Link
            to="/legal/$slug"
            params={{ slug: LEGAL_SLUGS[document] }}
            className="text-xs font-medium underline underline-offset-4"
          >
            Leerlo como lo ven todos
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

/** «Versión 2 · 3 dic 2026», «Versión 1, falta la 2» or «Pendiente». */
function Accepted({
  document,
  accepted,
  current,
}: {
  document: LegalDocument;
  accepted: LegalAcceptance | null;
  current: number;
}) {
  const name = document === 'TERMS_OF_USE' ? 'Términos' : 'Aviso';
  const upToDate = accepted?.number === current;
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{name}:</span>
      {upToDate ? (
        <span>
          versión {accepted.number} · {formatShortDate(dayKey(accepted.acceptedAt))}
        </span>
      ) : (
        <Badge variant="outline">
          {accepted ? `Aceptó la ${accepted.number}, falta la ${current}` : 'Pendiente'}
        </Badge>
      )}
    </span>
  );
}

function AcceptancesCard() {
  const list = useQuery(legalAcceptancesQueryOptions);
  if (list.isPending) return <p className="text-muted-foreground">Cargando…</p>;
  if (list.isError) return <FormError message={errorMessage(list.error)} />;
  const { current, accounts } = list.data;
  const published = LEGAL_DOCUMENTS.filter((document) => current[document] !== null);
  if (published.length === 0) return null;
  const active = accounts.filter((account) => !account.disabled);
  const upToDate = active.filter((account) =>
    published.every((document) => account.accepted[document]?.number === current[document]),
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Quién aceptó</h2>
        </CardTitle>
        <CardDescription>
          {upToDate.length} de {active.length} cuentas activas aceptaron las versiones vigentes. Tú
          no aceptas: los publicas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {accounts.map((account) => (
            <li key={account.userId} className="flex flex-col gap-1 py-2">
              <span className="flex items-center gap-2 font-medium">
                {userLabel(account)}
                {account.disabled && <Badge variant="secondary">Desactivada</Badge>}
              </span>
              {published.map((document) => (
                <Accepted
                  key={document}
                  document={document}
                  accepted={account.accepted[document]}
                  current={current[document] ?? 0}
                />
              ))}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/**
 * The superadmin's: publishes the terms of use and the privacy notice, as the one responsible
 * for the software, and sees who accepted which version (phase 42, ADR-0042).
 */
export function LegalAdminPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-lg font-bold">Términos y privacidad</h1>
        <p className="text-xs/relaxed text-muted-foreground">
          Cada cuenta, menos la tuya, los acepta antes de usar la app, y otra vez con cada versión
          nueva. Cualquiera puede leerlos, aun sin sesión.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {LEGAL_DOCUMENTS.map((document) => (
          <DocumentCard key={document} document={document} />
        ))}
      </div>
      <AcceptancesCard />
    </div>
  );
}
