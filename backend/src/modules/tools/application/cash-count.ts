import { Inject, Injectable } from '@nestjs/common';
import { type Actor, CLOCK, type Clock, type Money } from '../../../shared-kernel/index.js';
import { GetMonthHistory } from '../../reports/application/index.js';
import {
  assertMaySaveCashCount,
  CASH_COUNT_REPOSITORY,
  type CashCountContent,
  type CashCountRepository,
  SavedCashCount,
} from '../domain/index.js';

// The cash counter's saved state (phase 38, ADR-0049). Every use case works on the caller's
// own count, by their session: no route takes a user's id, so nobody, not even the
// superadmin, can ask for someone else's. None is audited: everyone reads the audit log, and
// a count is private and changes nothing of the building's.

/** The caller's last count, if they kept one. */
@Injectable()
export class GetCashCount {
  constructor(@Inject(CASH_COUNT_REPOSITORY) private readonly counts: CashCountRepository) {}

  execute(actor: Actor): Promise<SavedCashCount | null> {
    return this.counts.findOf(actor.userId);
  }
}

/** An owner keeps their count, with the book's cash at that moment, replacing the last. */
@Injectable()
export class SaveCashCount {
  constructor(
    @Inject(CASH_COUNT_REPOSITORY) private readonly counts: CashCountRepository,
    private readonly history: GetMonthHistory,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, content: CashCountContent): Promise<SavedCashCount> {
    assertMaySaveCashCount(actor);
    const count = SavedCashCount.save(
      actor.userId,
      content,
      await this.cashNow(actor),
      this.clock.now(),
    );
    await this.counts.save(count);
    return count;
  }

  /** The newest month's closing balance, live while it is open: the home's «Caja». */
  private async cashNow(actor: Actor): Promise<Money | null> {
    const { months } = await this.history.execute(actor);
    return months[0]?.closingBalance ?? null;
  }
}

/** «Borrar lo guardado»: the caller's count goes; nothing else does. */
@Injectable()
export class ClearCashCount {
  constructor(@Inject(CASH_COUNT_REPOSITORY) private readonly counts: CashCountRepository) {}

  async execute(actor: Actor): Promise<void> {
    await this.counts.removeOf(actor.userId);
  }
}
