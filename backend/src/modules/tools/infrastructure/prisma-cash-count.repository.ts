import { Injectable } from '@nestjs/common';
import { fromDbInstant, toDbInstant } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { Money } from '../../../shared-kernel/index.js';
import { type CashCountRepository, type CashPieces, SavedCashCount } from '../domain/index.js';

@Injectable()
export class PrismaCashCountRepository implements CashCountRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async findOf(userId: string): Promise<SavedCashCount | null> {
    const row = await this.database.db.cashCount.findUnique({ where: { userId } });
    return (
      row &&
      SavedCashCount.restore({
        userId: row.userId,
        pieces: row.pieces as CashPieces,
        account: Money.ofCentavos(row.account),
        cashAtSave: row.cashAtSave === null ? null : Money.ofCentavos(row.cashAtSave),
        savedAt: fromDbInstant(row.savedAt),
      })
    );
  }

  async save(count: SavedCashCount): Promise<void> {
    const data = {
      pieces: count.pieces,
      account: count.account.centavos,
      cashAtSave: count.cashAtSave?.centavos ?? null,
      savedAt: toDbInstant(count.savedAt),
    };
    await this.database.db.cashCount.upsert({
      where: { userId: count.userId },
      create: { userId: count.userId, ...data },
      update: data,
    });
  }

  async removeOf(userId: string): Promise<void> {
    await this.database.db.cashCount.deleteMany({ where: { userId } });
  }
}
