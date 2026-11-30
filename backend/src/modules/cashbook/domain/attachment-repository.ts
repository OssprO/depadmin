import type { YearMonth } from '../../../shared-kernel/index.js';

/** A file of a row; what the file is comes from `FILE_STORE`. */
export interface AttachmentLink {
  readonly movementId: string;
  readonly fileId: string;
}

/**
 * Port: which files back which rows (ADR-0036). A file taken off a row keeps its link; the
 * file itself is marked removed in `FILE_STORE`, which then leaves it out.
 */
export interface AttachmentRepository {
  add(link: AttachmentLink): Promise<void>;
  /** Every file ever attached to the row. */
  of(movementId: string): Promise<AttachmentLink[]>;
  /** Every file ever attached to a row dated in the month. */
  inMonth(month: YearMonth): Promise<AttachmentLink[]>;
}

export const ATTACHMENT_REPOSITORY = Symbol('AttachmentRepository');
