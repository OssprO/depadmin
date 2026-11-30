import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  creationOf,
  FILE_STORE,
  type FileStore,
  type FileUpload,
  NotFoundError,
  removalOf,
  type StoredFile,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import {
  ATTACHMENT_REPOSITORY,
  type AttachmentRepository,
  CASH_MOVEMENT_REPOSITORY,
  type CashMovementRepository,
} from '../domain/index.js';
import { type Attachment, ATTACHMENT_AUDIT, AttachmentAuditAction } from './attachment-audit.js';
import { CashbookAccess } from './cashbook-access.js';

// The files that back a row of the book (ADR-0036): a ticket, an invoice. Whoever can
// change the row adds and removes them, while its month is open; everyone signed in sees
// them, like the rest of the book.

/** The files of a row still attached, oldest first. */
async function filesOf(
  links: AttachmentRepository,
  files: FileStore,
  movementId: string,
): Promise<StoredFile[]> {
  return files.describe((await links.of(movementId)).map(({ fileId }) => fileId));
}

@Injectable()
export class AttachToMovement {
  constructor(
    @Inject(CASH_MOVEMENT_REPOSITORY) private readonly movements: CashMovementRepository,
    @Inject(ATTACHMENT_REPOSITORY) private readonly links: AttachmentRepository,
    @Inject(FILE_STORE) private readonly files: FileStore,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly access: CashbookAccess,
  ) {}

  /**
   * The checks run first, so nobody who may not add a file gets one onto the disk; the file
   * is kept (checked, re-encoded, written) outside any transaction, and the checks run again
   * with it recorded, in case the month closed meanwhile.
   */
  async execute(actor: Actor, movementId: string, upload: FileUpload): Promise<Attachment> {
    await this.unitOfWork.run(() => this.check(actor, movementId));
    const file = await this.files.keep(upload);
    return this.unitOfWork.run(async () => {
      const month = await this.check(actor, movementId);
      await this.files.record(file, this.clock.now());
      await this.links.add({ movementId, fileId: file.id });
      const attachment = { movementId, file };
      if (!(await this.access.isHistory(month))) {
        await this.audit.record(
          actor,
          creationOf(ATTACHMENT_AUDIT, AttachmentAuditAction.ADDED, attachment),
        );
      }
      return attachment;
    });
  }

  private async check(actor: Actor, movementId: string) {
    const stored = await this.movements.findById(movementId);
    if (!stored) throw movementNotFound(movementId);
    const cashbook = await this.access.forWriting(actor, stored.month);
    const attached = await filesOf(this.links, this.files, movementId);
    cashbook.assertCanAttach(movementId, attached.length);
    return stored.month;
  }
}

/** Takes a file off a row: it leaves the row at once, and the disk a month later. */
@Injectable()
export class RemoveAttachment {
  constructor(
    @Inject(CASH_MOVEMENT_REPOSITORY) private readonly movements: CashMovementRepository,
    @Inject(ATTACHMENT_REPOSITORY) private readonly links: AttachmentRepository,
    @Inject(FILE_STORE) private readonly files: FileStore,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly access: CashbookAccess,
  ) {}

  execute(actor: Actor, movementId: string, fileId: string): Promise<void> {
    return this.unitOfWork.run(async () => {
      const stored = await this.movements.findById(movementId);
      if (!stored) throw movementNotFound(movementId);
      const cashbook = await this.access.forWriting(actor, stored.month);
      cashbook.assertCanDetach(movementId);
      const file = (await filesOf(this.links, this.files, movementId)).find(
        ({ id }) => id === fileId,
      );
      if (!file) throw attachmentNotFound(movementId, fileId);
      await this.files.discard(fileId, this.clock.now());
      if (!(await this.access.isHistory(stored.month))) {
        await this.audit.record(
          actor,
          removalOf(ATTACHMENT_AUDIT, AttachmentAuditAction.REMOVED, { movementId, file }),
        );
      }
    });
  }
}

/** A file of a row, with its bytes, for whoever is signed in. */
@Injectable()
export class ReadAttachment {
  constructor(
    @Inject(ATTACHMENT_REPOSITORY) private readonly links: AttachmentRepository,
    @Inject(FILE_STORE) private readonly files: FileStore,
  ) {}

  async execute(movementId: string, fileId: string) {
    const linked = (await this.links.of(movementId)).some((link) => link.fileId === fileId);
    const read = linked ? await this.files.read(fileId) : null;
    if (!read) throw attachmentNotFound(movementId, fileId);
    return read;
  }
}

const movementNotFound = (id: string) =>
  new NotFoundError('MOVEMENT_NOT_FOUND', `There is no movement ${id}`);

const attachmentNotFound = (movementId: string, fileId: string) =>
  new NotFoundError('ATTACHMENT_NOT_FOUND', `Movement ${movementId} has no file ${fileId}`);
