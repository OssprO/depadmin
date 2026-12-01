import { Module } from '@nestjs/common';
import {
  ApplyVotedChange,
  GetRates,
  GetRateSchedule,
  GetVotingRules,
  RecordEarlierRates,
  WithdrawRateChange,
  WithdrawVotedChange,
} from './application/index.js';
import { RATE_SETTINGS_REPOSITORY, VOTING_RULES_REPOSITORY } from './domain/index.js';
import { RatesController, VotingRulesController } from './http/rates.controller.js';
import { PrismaRateSettingsRepository } from './infrastructure/prisma-rate-settings.repository.js';
import { PrismaVotingRulesRepository } from './infrastructure/prisma-voting-rules.repository.js';

/**
 * The building's parameters: the rates, and the rules of the votes. Governance applies the
 * changes the owners approve by vote (ADR-0038) through `ApplyVotedChange`.
 */
@Module({
  controllers: [RatesController, VotingRulesController],
  providers: [
    { provide: RATE_SETTINGS_REPOSITORY, useClass: PrismaRateSettingsRepository },
    { provide: VOTING_RULES_REPOSITORY, useClass: PrismaVotingRulesRepository },
    GetRates,
    RecordEarlierRates,
    GetRateSchedule,
    WithdrawRateChange,
    ApplyVotedChange,
    WithdrawVotedChange,
    GetVotingRules,
  ],
  exports: [GetRates, RecordEarlierRates, ApplyVotedChange, WithdrawVotedChange, GetVotingRules],
})
export class SettingsModule {}
