import { Injectable } from '@nestjs/common';
import { toDbInstant, toDbMonth } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type { Instant } from '../../../shared-kernel/index.js';
import type { ReminderKey, ReminderLog } from '../domain/index.js';

@Injectable()
export class PrismaReminderLog implements ReminderLog {
  constructor(private readonly database: PrismaDatabase) {}

  /** `ON CONFLICT DO NOTHING`: of two runs at once, the second waits and inserts nothing. */
  async claim(key: ReminderKey, at: Instant): Promise<boolean> {
    const { count } = await this.database.db.reminderSent.createMany({
      data: [
        {
          kind: key.kind,
          month: toDbMonth(key.month),
          recipient: key.recipient,
          sentAt: toDbInstant(at),
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }
}
