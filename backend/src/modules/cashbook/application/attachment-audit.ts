import type { AuditSubject, StoredFile } from '../../../shared-kernel/index.js';

export const AttachmentAuditAction = {
  ADDED: 'ATTACHMENT_ADDED',
  REMOVED: 'ATTACHMENT_REMOVED',
} as const;

/** A file of a row, as the log keeps it: what it was, never its bytes (ADR-0036). */
export interface Attachment {
  readonly movementId: string;
  readonly file: StoredFile;
}

export const ATTACHMENT_AUDIT: AuditSubject<Attachment> = {
  entity: 'attachment',
  id: ({ file }) => file.id,
  label: ({ file }) => file.name,
  snapshot: ({ movementId, file }) => ({
    movement: movementId,
    name: file.name,
    mediaType: file.mediaType,
    size: file.size,
    sha256: file.sha256,
  }),
};
