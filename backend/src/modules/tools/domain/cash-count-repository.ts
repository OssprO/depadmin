import type { SavedCashCount } from './cash-count.js';

/** One count per user: saving replaces the last one. */
export interface CashCountRepository {
  findOf(userId: string): Promise<SavedCashCount | null>;
  save(count: SavedCashCount): Promise<void>;
  removeOf(userId: string): Promise<void>;
}

export const CASH_COUNT_REPOSITORY = Symbol('CashCountRepository');
