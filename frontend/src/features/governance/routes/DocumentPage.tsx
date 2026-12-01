import { useQuery } from '@tanstack/react-query';
import { FileActions } from '@/components/FileActions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { documentQueryOptions, fetchDocumentPdf } from '../api';
import { DocumentText } from '../components/DocumentText';
import { InitialVersionSheet } from '../components/InitialVersionSheet';
import { ReformsCard } from '../components/ReformsCard';
import { VersionsSheet } from '../components/VersionsSheet';
import { DOCUMENTS, type DocumentSlug } from '../labels';
import { sectionsOf, validityOf } from '../text';

/** Its sections, to jump to one; the address does not change, so «Atrás» leaves the page. */
function Index({ text }: { text: string }) {
  const sections = sectionsOf(text);
  if (sections.length < 2) return null;
  return (
    <nav aria-label="Índice">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className="underline underline-offset-2"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * A document of the building (ADR-0037): the version in force, with its amounts from the
 * rates, an index of its sections and its PDF; earlier versions in «Versiones». The
 * superadmin transcribes it, and corrects the transcription while it is the only version.
 */
export function DocumentPage({ slug }: { slug: DocumentSlug }) {
  const { kind, title } = DOCUMENTS[slug];
  const query = useQuery(documentQueryOptions(kind));
  const data = query.data;
  const current = data?.current ?? null;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">{title}</h1>
      {query.isPending && <p className="text-muted-foreground">Cargando…</p>}
      {query.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-muted-foreground">No se pudo cargar el documento.</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {data && !current && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted-foreground">
            {data.canSetInitial
              ? 'Todavía no está en la app. Captúralo como está en el papel.'
              : 'Todavía no está en la app: lo captura el superadmin, como está en el papel.'}
          </p>
          {data.canSetInitial && <InitialVersionSheet kind={kind} current={null} />}
        </div>
      )}
      {data && current && (
        <>
          <div className="flex flex-col gap-1">
            <p>
              Versión {current.number} · {validityOf(current)}
            </p>
            <p className="text-muted-foreground">{current.reason}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <VersionsSheet kind={kind} versions={data.versions} />
            {data.canSetInitial && <InitialVersionSheet kind={kind} current={current} />}
          </div>
          <FileActions fetchFile={() => fetchDocumentPdf(kind)} title={title} />
          <Index text={current.text} />
          <Card size="sm">
            <CardContent>
              <DocumentText text={current.text} values={current.parameters} />
            </CardContent>
          </Card>
          <ReformsCard kind={kind} baseText={current.text} />
        </>
      )}
    </div>
  );
}
