import { Injectable } from '@nestjs/common';
import { toDbDate } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { LocalDate, type YearMonth } from '../../../shared-kernel/index.js';
import type { AttachmentLink, AttachmentRepository } from '../domain/index.js';

@Injectable()
export class PrismaAttachmentRepository implements AttachmentRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async add(link: AttachmentLink): Promise<void> {
    await this.database.db.movementAttachment.create({ data: link });
  }

  of(movementId: string): Promise<AttachmentLink[]> {
    return this.database.db.movementAttachment.findMany({ where: { movementId } });
  }

  inMonth(month: YearMonth): Promise<AttachmentLink[]> {
    return this.database.db.movementAttachment.findMany({
      where: {
        movement: {
          date: { gte: toDbDate(LocalDate.firstOf(month)), lte: toDbDate(LocalDate.lastOf(month)) },
        },
      },
      select: { movementId: true, fileId: true },
    });
  }
}
