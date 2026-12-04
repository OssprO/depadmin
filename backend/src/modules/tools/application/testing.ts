// In-memory adapter for the cash counter's specs. Excluded from the build.
import { SavedCashCount, type CashCountRepository } from '../domain/index.js';

export class InMemoryCashCountRepository implements CashCountRepository {
  readonly rows = new Map<string, SavedCashCount>();

  findOf(userId: string): Promise<SavedCashCount | null> {
    const row = this.rows.get(userId);
    return Promise.resolve(
      row
        ? SavedCashCount.restore({
            userId: row.userId,
            pieces: { ...row.pieces },
            account: row.account,
            cashAtSave: row.cashAtSave,
            savedAt: row.savedAt,
          })
        : null,
    );
  }

  save(count: SavedCashCount): Promise<void> {
    this.rows.set(count.userId, count);
    return Promise.resolve();
  }

  removeOf(userId: string): Promise<void> {
    this.rows.delete(userId);
    return Promise.resolve();
  }
}
