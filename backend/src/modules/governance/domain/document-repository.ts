import type { DocumentKind, DocumentVersion, GoverningDocument } from './governing-document.js';

/** Port: the versions of the building's documents. */
export interface DocumentRepository {
  load(kind: DocumentKind): Promise<GoverningDocument>;
  /** Stores the initial version, or replaces it (a correction). */
  saveInitial(version: DocumentVersion): Promise<void>;
  /** A later version: the one an approved reform became. */
  addVersion(version: DocumentVersion): Promise<void>;
  /**
   * Holds the document until the current unit of work ends: a reform approved and the
   * initial version corrected, or two reforms approved, happen one after the other.
   */
  lock(kind: DocumentKind): Promise<void>;
}

export const DOCUMENT_REPOSITORY = Symbol('DocumentRepository');
