import {
  ConflictError,
  type LocalDate,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/index.js';
import type { RateAgreement } from './rate-timeline.js';

/** The rules of a vote (ADR-0038), voted like the rates (question 30). */
export const VOTING_RULE_NAMES = ['votingMajority', 'votingDays'] as const;
export type VotingRuleName = (typeof VOTING_RULE_NAMES)[number];

/** Until the building votes others: 6 of the 10 deptos, 15 days (question 22). */
export const FIRST_VOTING_RULES: Readonly<Record<VotingRuleName, number>> = {
  votingMajority: 6,
  votingDays: 15,
};

/** The range each rule may take: deptos of ten, days to vote. */
export const VOTING_RULE_LIMITS: Readonly<Record<VotingRuleName, { min: number; max: number }>> = {
  votingMajority: { min: 1, max: 10 },
  votingDays: { min: 1, max: 60 },
};

export interface VotingRuleChange {
  readonly rule: VotingRuleName;
  /** The first day of the month it applies from. */
  readonly effectiveFrom: LocalDate;
  readonly value: number;
  /** The vote that approved it. */
  readonly agreement: RateAgreement;
  readonly reformId: string;
}

export const isVotingRule = (name: string): name is VotingRuleName =>
  (VOTING_RULE_NAMES as readonly string[]).includes(name);

/**
 * The rules of the votes over time: each rule starts with its first value, and a change
 * applies from its month on. A reform keeps the rules of the day it was published.
 */
export class VotingRules {
  private constructor(private readonly changes: readonly VotingRuleChange[]) {}

  static restore(changes: readonly VotingRuleChange[]): VotingRules {
    return new VotingRules([...changes].sort((a, b) => a.effectiveFrom.compareTo(b.effectiveFrom)));
  }

  /** Oldest first. */
  historyOf(rule: VotingRuleName): readonly VotingRuleChange[] {
    return this.changes.filter((change) => change.rule === rule);
  }

  valueOn(rule: VotingRuleName, day: LocalDate): number {
    return (
      this.historyOf(rule).findLast((change) => !change.effectiveFrom.isAfter(day))?.value ??
      FIRST_VOTING_RULES[rule]
    );
  }

  /** A new value from a month after its latest change, never rewriting the past; in range. */
  with(change: VotingRuleChange): VotingRules {
    const { min, max } = VOTING_RULE_LIMITS[change.rule];
    if (!Number.isInteger(change.value) || change.value < min || change.value > max) {
      throw new ValidationError(
        'VOTING_RULE_INVALID',
        `${change.rule} must be between ${min} and ${max}`,
      );
    }
    const latest = this.historyOf(change.rule).at(-1);
    if (latest && !change.effectiveFrom.isAfter(latest.effectiveFrom)) {
      throw new ConflictError(
        'RATE_CHANGE_NOT_LATEST',
        `${change.rule} already changes on ${latest.effectiveFrom}; a new value goes after it`,
      );
    }
    return VotingRules.restore([...this.changes, change]);
  }

  without(rule: VotingRuleName, effectiveFrom: LocalDate): VotingRules {
    if (!this.historyOf(rule).some((c) => c.effectiveFrom.equals(effectiveFrom))) {
      throw new NotFoundError('RATE_CHANGE_NOT_FOUND', `${rule} has no change on ${effectiveFrom}`);
    }
    return VotingRules.restore(
      this.changes.filter((c) => !(c.rule === rule && c.effectiveFrom.equals(effectiveFrom))),
    );
  }
}

/** Port: the rules of the votes. */
export interface VotingRulesRepository {
  load(): Promise<VotingRules>;
  add(change: VotingRuleChange): Promise<void>;
  remove(rule: VotingRuleName, effectiveFrom: LocalDate): Promise<void>;
}

export const VOTING_RULES_REPOSITORY = Symbol('VotingRulesRepository');
