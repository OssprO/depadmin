import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { Acceptance, LegalVersion } from '../domain/index.js';

export const LegalAuditAction = {
  PUBLISHED: 'LEGAL_VERSION_PUBLISHED',
  ACCEPTED: 'LEGAL_VERSION_ACCEPTED',
} as const;

/** A published version, under its document, with the whole text: what everyone was shown. */
export const LEGAL_VERSION_AUDIT: AuditSubject<LegalVersion> = {
  entity: 'legal_document',
  id: (version) => version.document,
  label: (version) => version.document,
  snapshot: (version) => ({
    version: version.number,
    summary: version.summary,
    text: version.text,
  }),
};

/** An account's acceptance of a version, under the account (who accepted is the actor). */
export const LEGAL_ACCEPTANCE_AUDIT: AuditSubject<Acceptance> = {
  entity: 'legal_acceptance',
  id: (acceptance) => acceptance.userId,
  label: (acceptance) => acceptance.document,
  snapshot: (acceptance) => ({ document: acceptance.document, version: acceptance.version }),
};
