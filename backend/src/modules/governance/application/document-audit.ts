import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { DocumentVersion } from '../domain/index.js';

export const DocumentAuditAction = {
  ADDED: 'DOCUMENT_VERSION_ADDED',
  CORRECTED: 'DOCUMENT_VERSION_CORRECTED',
} as const;

/**
 * A version of a document in the audit log, labelled by its document. The whole text goes
 * in: a corrected transcription leaves what it said before only here.
 */
export const DOCUMENT_AUDIT: AuditSubject<DocumentVersion> = {
  entity: 'governing_document',
  id: (version) => version.kind,
  label: (version) => version.kind,
  snapshot: (version) => ({
    version: version.number,
    effectiveFrom: String(version.effectiveFrom),
    reason: version.reason,
    text: version.text,
  }),
};
