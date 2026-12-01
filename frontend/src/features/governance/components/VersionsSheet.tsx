import type { DocumentKind, DocumentVersionSummary } from '@depadmin/shared';
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { versionQueryOptions } from '../api';
import { validityOf } from '../text';
import { DocumentText } from './DocumentText';
import { TextDiff } from './TextDiff';

type Viewing = { readonly number: number; readonly compare: boolean };

/** An earlier version: read as it was, or compared with the one in force. */
function VersionView({
  kind,
  viewing,
  current,
}: {
  kind: DocumentKind;
  viewing: Viewing;
  current: number;
}) {
  const version = useQuery(versionQueryOptions(kind, viewing.number));
  const latest = useQuery({ ...versionQueryOptions(kind, current), enabled: viewing.compare });
  if (version.isError || latest.isError) {
    return <p className="text-muted-foreground">No se pudo cargar la versión.</p>;
  }
  if (!version.data || (viewing.compare && !latest.data)) {
    return <p className="text-muted-foreground">Cargando…</p>;
  }
  return viewing.compare && latest.data ? (
    <TextDiff before={version.data.text} after={latest.data.text} />
  ) : (
    <DocumentText text={version.data.text} values={version.data.parameters} />
  );
}

/**
 * Every version of a document, newest first. Each is read on screen as it was, with the
 * amounts of its time, and an earlier one is compared with the one in force; only the one
 * in force is printed.
 */
export function VersionsSheet({
  kind,
  versions,
}: {
  kind: DocumentKind;
  versions: readonly DocumentVersionSummary[];
}) {
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const current = versions[0]?.number ?? 1;
  return (
    <Sheet onOpenChange={() => setViewing(null)}>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <ClockCounterClockwiseIcon /> Versiones ({versions.length})
      </SheetTrigger>
      <FormSheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Versiones</SheetTitle>
          <SheetDescription>
            La más reciente es la vigente, y es la única que se descarga.
          </SheetDescription>
        </SheetHeader>
        <ol className="flex flex-col gap-3 px-4 pb-4">
          {versions.map((version) => (
            <li key={version.number} className="flex flex-col gap-2 border-t pt-3">
              <div>
                <p className="font-medium">
                  Versión {version.number}
                  {version.number === current && ' (vigente)'}
                </p>
                <p className="text-muted-foreground">{validityOf(version)}</p>
                <p>{version.reason}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={viewing?.number === version.number && !viewing.compare}
                  onClick={() => setViewing({ number: version.number, compare: false })}
                >
                  Leer <span className="sr-only">la versión {version.number}</span>
                </Button>
                {version.number !== current && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-pressed={viewing?.number === version.number && viewing.compare}
                    onClick={() => setViewing({ number: version.number, compare: true })}
                  >
                    Comparar con la vigente{' '}
                    <span className="sr-only">la versión {version.number}</span>
                  </Button>
                )}
              </div>
              {viewing?.number === version.number && (
                <section
                  aria-label={
                    viewing.compare
                      ? `Versión ${version.number} comparada con la vigente`
                      : `Texto de la versión ${version.number}`
                  }
                  className="bg-muted p-3"
                >
                  <VersionView kind={kind} viewing={viewing} current={current} />
                </section>
              )}
            </li>
          ))}
        </ol>
      </FormSheetContent>
    </Sheet>
  );
}
