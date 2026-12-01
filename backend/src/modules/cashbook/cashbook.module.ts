import { Module } from '@nestjs/common';
import { ShiftsModule } from '../shifts/shifts.module.js';
import {
  AddMovement,
  AttachToMovement,
  CashbookAccess,
  ImportMovements,
  ReadAttachment,
  ReadCashbook,
  RecordCleaningVisits,
  RemoveAttachment,
  RemoveMovement,
  ReviseMovement,
} from './application/index.js';
import { ATTACHMENT_REPOSITORY, CASH_MOVEMENT_REPOSITORY } from './domain/index.js';
import { AttachmentsController } from './http/attachments.controller.js';
import { MovementsController } from './http/movements.controller.js';
import { PrismaAttachmentRepository } from './infrastructure/prisma-attachment.repository.js';
import { PrismaCashMovementRepository } from './infrastructure/prisma-cash-movement.repository.js';

@Module({
  // Who may write a month comes from the shift calendar; files, from the global FILE_STORE.
  imports: [ShiftsModule],
  controllers: [MovementsController, AttachmentsController],
  providers: [
    { provide: CASH_MOVEMENT_REPOSITORY, useClass: PrismaCashMovementRepository },
    { provide: ATTACHMENT_REPOSITORY, useClass: PrismaAttachmentRepository },
    CashbookAccess,
    AddMovement,
    ReviseMovement,
    RemoveMovement,
    RecordCleaningVisits,
    ImportMovements,
    ReadCashbook,
    AttachToMovement,
    RemoveAttachment,
    ReadAttachment,
  ],
  exports: [ReadCashbook, ImportMovements],
})
export class CashbookModule {}
