import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { ReceiptIssue } from '../domain/index.js';

export const ReceiptAuditAction = { ISSUED: 'RECEIPT_ISSUED' } as const;

/**
 * An issued receipt, under its payment's id (the issuer is the actor): its folio and the
 * fingerprint it vouches for.
 */
export const RECEIPT_ISSUE_AUDIT: AuditSubject<ReceiptIssue> = {
  entity: 'receipt_issue',
  id: (issue) => issue.movementId,
  label: (issue) => `Folio ${String(issue.folio).padStart(4, '0')}`,
  snapshot: (issue) => ({
    folio: issue.folio,
    fingerprint: issue.fingerprint,
    unit: issue.issuedBy.unit.value,
  }),
};
