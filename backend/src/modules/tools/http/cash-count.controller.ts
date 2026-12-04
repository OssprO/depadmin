import { Body, Controller, Delete, Get, HttpCode, Put } from '@nestjs/common';
import {
  type CashCountResponse,
  type SaveCashCountRequest,
  type SavedCashCount as SavedValue,
  saveCashCountRequestSchema,
} from '@depadmin/shared';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, Money } from '../../../shared-kernel/index.js';
import { ClearCashCount, GetCashCount, SaveCashCount } from '../application/index.js';
import type { SavedCashCount } from '../domain/index.js';

const toSaved = (count: SavedCashCount): SavedValue => ({
  pieces: { ...count.pieces },
  account: count.account.centavos,
  cashAtSave: count.cashAtSave?.centavos ?? null,
  savedAt: String(count.savedAt),
});

/**
 * The cash counter's saved state (phase 38, ADR-0049), always the caller's own: the route
 * has no user id, so nobody can ask for another's.
 */
@Controller('tools/cash-count')
export class CashCountController {
  constructor(
    private readonly getCashCount: GetCashCount,
    private readonly saveCashCount: SaveCashCount,
    private readonly clearCashCount: ClearCashCount,
  ) {}

  @Get()
  async get(@CurrentActor() actor: Actor): Promise<CashCountResponse> {
    const saved = await this.getCashCount.execute(actor);
    return { saved: saved && toSaved(saved) };
  }

  @Put()
  async save(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(saveCashCountRequestSchema)) body: SaveCashCountRequest,
  ): Promise<SavedValue> {
    return toSaved(
      await this.saveCashCount.execute(actor, {
        pieces: body.pieces,
        account: Money.ofCentavos(body.account),
      }),
    );
  }

  @Delete()
  @HttpCode(204)
  async clear(@CurrentActor() actor: Actor): Promise<void> {
    await this.clearCashCount.execute(actor);
  }
}
