import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import {
  type RateChangeParams,
  rateChangeParamsSchema,
  type RateChangeValue,
  type RatesResponse,
  type VotingRulesResponse,
} from '@depadmin/shared';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, YearMonth } from '../../../shared-kernel/index.js';
import { GetRateSchedule, GetVotingRules, WithdrawRateChange } from '../application/index.js';
import type { RateChange } from '../domain/index.js';

const toChange = ({ effectiveFrom, amount, agreement, reformId }: RateChange): RateChangeValue => ({
  effectiveFrom: String(effectiveFrom),
  amount: amount.centavos,
  agreement: agreement ? { on: String(agreement.on), summary: agreement.summary } : null,
  reformId: reformId ?? null,
});

@Controller('rates')
export class RatesController {
  constructor(
    private readonly schedule: GetRateSchedule,
    private readonly withdrawRateChange: WithdrawRateChange,
  ) {}

  @Get()
  async list(@CurrentActor() actor: Actor): Promise<RatesResponse> {
    const { canChange, rates } = await this.schedule.execute(actor);
    return {
      canChange,
      rates: rates.map(({ rate, current, history, earliestMonth }) => ({
        rate,
        current: current?.centavos ?? null,
        history: history.map((change) => ({
          ...toChange(change),
          upcoming: change.upcoming,
          withdrawable: change.withdrawable,
        })),
        earliestMonth: String(earliestMonth),
      })),
    };
  }

  @Delete('changes/:rate/:from')
  @HttpCode(204)
  async withdraw(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(rateChangeParamsSchema)) params: RateChangeParams,
  ): Promise<void> {
    await this.withdrawRateChange.execute(actor, params.rate, YearMonth.parse(params.from));
  }
}

/**
 * The rules of the votes (ADR-0038): the deptos in favor needed and the days to vote, with
 * their history. They change by vote, from a reform of a parameter; everyone reads them.
 */
@Controller('voting-rules')
export class VotingRulesController {
  constructor(private readonly rules: GetVotingRules) {}

  @Get()
  async list(): Promise<VotingRulesResponse> {
    return (await this.rules.schedule()).map(({ rule, current, history }) => ({
      rule,
      current,
      history: history.map((change) => ({
        effectiveFrom: String(change.effectiveFrom),
        value: change.value,
        agreement: { on: String(change.agreement.on), summary: change.agreement.summary },
        reformId: change.reformId,
        upcoming: change.upcoming,
      })),
    }));
  }
}
