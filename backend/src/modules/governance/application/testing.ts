// In-memory adapters for the governance specs. Excluded from the build.
import {
  type DocumentKind,
  type DocumentRepository,
  type DocumentVersion,
  GoverningDocument,
} from '../domain/index.js';
import type { DocumentRenderer, PrintedDocument } from './documents.js';

export class InMemoryDocumentRepository implements DocumentRepository {
  readonly versions: DocumentVersion[] = [];

  load(kind: DocumentKind): Promise<GoverningDocument> {
    return Promise.resolve(
      GoverningDocument.of(
        kind,
        this.versions.filter((version) => version.kind === kind),
      ),
    );
  }

  saveInitial(version: DocumentVersion): Promise<void> {
    const at = this.versions.findIndex((v) => v.kind === version.kind && v.number === 1);
    if (at >= 0) this.versions[at] = version;
    else this.versions.push(version);
    return Promise.resolve();
  }
}

/** Keeps what it is asked to print; the bytes just name the document. */
export class RecordingDocumentRenderer implements DocumentRenderer {
  readonly printed: PrintedDocument[] = [];

  render(document: PrintedDocument): Promise<Uint8Array> {
    this.printed.push(document);
    return Promise.resolve(new TextEncoder().encode(document.version.kind));
  }
}
