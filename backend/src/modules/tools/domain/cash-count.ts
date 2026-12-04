import {
  type Actor,
  ForbiddenError,
  type Instant,
  type Money,
  ValidationError,
} from '../../../shared-kernel/index.js';

/** As many pieces of one denomination as the counter's field takes: five digits. */
export const PIECES_MAX = 99_999;

/** How many pieces of each denomination, by its id. */
export type CashPieces = Readonly<Record<string, number>>;

/** What a count holds: the pieces, and what is in the administrator's own account. */
export interface CashCountContent {
  readonly pieces: CashPieces;
  readonly account: Money;
}

export interface SavedCashCountProps extends CashCountContent {
  readonly userId: string;
  /** The book's cash when it was saved; null before the books started. */
  readonly cashAtSave: Money | null;
  readonly savedAt: Instant;
}

/**
 * Who keeps a count (phase 38): any owner, each their own, since every owner administers in
 * turn and squares the cash at the handover. A reader and the superadmin count and compare,
 * without keeping it.
 */
export function assertMaySaveCashCount(actor: Actor): void {
  if (actor.role === 'READER') {
    throw new ForbiddenError('READ_ONLY', `User ${actor.userId} can only read`);
  }
  if (actor.role === 'SUPERADMIN') {
    throw new ForbiddenError('OWNERS_ONLY', 'The superadmin counts without keeping the count');
  }
}

/**
 * The last cash count a user kept (phase 38, ADR-0049): private to them, one per user and no
 * history. It is not the building's: it changes no book nor account, so it is not audited.
 */
export class SavedCashCount {
  private constructor(private readonly props: SavedCashCountProps) {}

  static save(
    userId: string,
    { pieces, account }: CashCountContent,
    cashAtSave: Money | null,
    savedAt: Instant,
  ): SavedCashCount {
    const kept: Record<string, number> = {};
    for (const [id, count] of Object.entries(pieces)) {
      if (!Number.isInteger(count) || count < 0 || count > PIECES_MAX) {
        throw new ValidationError('CASH_COUNT_INVALID', `${count} pieces of ${id}`);
      }
      if (count > 0) kept[id] = count;
    }
    if (account.isNegative()) {
      throw new ValidationError('CASH_COUNT_INVALID', `The account cannot hold ${account}`);
    }
    return new SavedCashCount({ userId, pieces: kept, account, cashAtSave, savedAt });
  }

  static restore(props: SavedCashCountProps): SavedCashCount {
    return new SavedCashCount(props);
  }

  get userId(): string {
    return this.props.userId;
  }

  /** Only the denominations with pieces. */
  get pieces(): CashPieces {
    return this.props.pieces;
  }

  get account(): Money {
    return this.props.account;
  }

  get cashAtSave(): Money | null {
    return this.props.cashAtSave;
  }

  get savedAt(): Instant {
    return this.props.savedAt;
  }
}
