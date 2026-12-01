import { Injectable } from '@nestjs/common';
import type { VotingRulesSource } from '../application/index.js';
import { DEFAULT_VOTING_RULES, type VotingRules } from '../domain/index.js';

/** 6 of 10 deptos and 15 days, every day: phase 27b makes them parameters voted on. */
@Injectable()
export class FixedVotingRules implements VotingRulesSource {
  on(): Promise<VotingRules> {
    return Promise.resolve(DEFAULT_VOTING_RULES);
  }
}
