import type { LegalDocument } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { FormError } from '@/components/FormError';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DocumentText } from '@/features/governance/components/DocumentText';
import { errorMessage } from '@/lib/error-messages';
import { legalDocumentQueryOptions, legalVersionQueryOptions } from '../api';
import { LEGAL_SLUGS, LEGAL_TITLES } from '../labels';
import { publishedOn } from '../text';

const OTHER: Record<LegalDocument, LegalDocument> = {
  TERMS_OF_USE: 'PRIVACY_NOTICE',
  PRIVACY_NOTICE: 'TERMS_OF_USE',
};

/** A version that is not the one in force, as it was published. */
function EarlierVersion({ document, number }: { document: LegalDocument; number: number }) {
  const version = useQuery(legalVersionQueryOptions(document, number));
  if (version.isPending) return <p className="text-muted-foreground">Cargando…</p>;
  if (version.isError) return <FormError message={errorMessage(version.error)} />;
  return <DocumentText text={version.data.text} />;
}

/**
 * The terms of use or the privacy notice (phase 42, ADR-0042), public: the version in force,
 * or an earlier one (`?version=`), and the list of them all.
 */
export function LegalPage({
  document,
  version,
}: {
  document: LegalDocument;
  version?: number | undefined;
}) {
  const legal = useQuery(legalDocumentQueryOptions(document));
  const title = LEGAL_TITLES[document];
  const other = OTHER[document];

  const body = () => {
    if (legal.isPending) return <p className="text-muted-foreground">Cargando…</p>;
    if (legal.isError) return <FormError message={errorMessage(legal.error)} />;
    const { current, versions } = legal.data;
    if (!current) {
      return <p className="text-muted-foreground">Todavía no se publica.</p>;
    }
    const earlier = version !== undefined && version !== current.number ? version : undefined;
    const shown = versions.find((entry) => entry.number === (earlier ?? current.number));
    return (
      <>
        <p className="text-sm text-muted-foreground">
          Versión {shown?.number ?? earlier} {shown && `· ${publishedOn(shown)}`}
        </p>
        {earlier !== undefined && (
          <Alert>
            <AlertDescription>
              Esta versión ya no está vigente.{' '}
              <Link
                to="/legal/$slug"
                params={{ slug: LEGAL_SLUGS[document] }}
                className="font-medium underline underline-offset-4"
              >
                Leer la versión vigente
              </Link>
            </AlertDescription>
          </Alert>
        )}
        {earlier === undefined ? (
          <DocumentText text={current.text} />
        ) : (
          <EarlierVersion document={document} number={earlier} />
        )}
        {versions.length > 1 && (
          <Card size="sm">
            <CardHeader>
              <CardTitle>
                <h2>Versiones</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {versions.map((entry) => (
                  <li key={entry.number} className="flex flex-col gap-0.5 py-2">
                    <span className="flex items-center gap-2">
                      <Link
                        to="/legal/$slug"
                        params={{ slug: LEGAL_SLUGS[document] }}
                        search={entry.number === current.number ? {} : { version: entry.number }}
                        className="font-medium underline underline-offset-4"
                      >
                        Versión {entry.number}
                      </Link>
                      {entry.number === current.number && (
                        <Badge variant="secondary">Vigente</Badge>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {entry.summary} · {publishedOn(entry)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">{title}</h1>
      {body()}
      <p className="text-sm">
        Lee también {other === 'PRIVACY_NOTICE' ? 'el' : 'los'}{' '}
        <Link
          to="/legal/$slug"
          params={{ slug: LEGAL_SLUGS[other] }}
          className="font-medium underline underline-offset-4"
        >
          {LEGAL_TITLES[other].toLowerCase()}
        </Link>
        .
      </p>
    </div>
  );
}
