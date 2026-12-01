import type { DocumentKind, DocumentVersion, GoverningDocument } from './governing-document.js';

/** Port: the versions of the building's documents. */
export interface DocumentRepository {
  load(kind: DocumentKind): Promise<GoverningDocument>;
  /** Stores the initial version, or replaces it (a correction). */
  saveInitial(version: DocumentVersion): Promise<void>;
}

export const DOCUMENT_REPOSITORY = Symbol('DocumentRepository');
