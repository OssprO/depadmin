import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { LocalDate } from '../../../shared-kernel/index.js';
import { rateAgreement } from './rate-timeline.js';
import {
  FIRST_VOTING_RULES,
  isVotingRule,
  VOTING_RULE_LIMITS,
  type VotingRuleChange,
  VotingRules,
} from './voting-rules.js';

// The rules of the votes over time (ADR-0038, phase 27b), at their edges (phase 43: the
// mutation tests found them untested in the domain).

const day = (text: string) => LocalDate.parse(text);
const change = (
  rule: VotingRuleChange['rule'],
  effectiveFrom: string,
  value: number,
): VotingRuleChange => ({
  rule,
  effectiveFrom: day(effectiveFrom),
  value,
  agreement: rateAgreement(day('2026-11-20'), 'Votación'),
  reformId: `r-${rule}-${effectiveFrom}`,
});

describe('VotingRules', () => {
  it('starts with the first rules, and a change applies from its day on', () => {
    const rules = VotingRules.restore([]).with(change('votingMajority', '2027-01-01', 7));

    expect(rules.valueOn('votingMajority', day('2026-12-31'))).toBe(
      FIRST_VOTING_RULES.votingMajority,
    );
    expect(rules.valueOn('votingMajority', day('2027-01-01'))).toBe(7);
    expect(rules.valueOn('votingDays', day('2027-06-01'))).toBe(FIRST_VOTING_RULES.votingDays);
  });

  it('reads the changes in date order, however they were stored', () => {
    const rules = VotingRules.restore([
      change('votingDays', '2027-03-01', 20),
      change('votingDays', '2027-01-01', 10),
    ]);

    expect(rules.historyOf('votingDays').map((c) => c.value)).toEqual([10, 20]);
    expect(rules.valueOn('votingDays', day('2027-02-15'))).toBe(10);
  });

  it.each([
    ['votingMajority', VOTING_RULE_LIMITS.votingMajority.min],
    ['votingMajority', VOTING_RULE_LIMITS.votingMajority.max],
    ['votingDays', VOTING_RULE_LIMITS.votingDays.min],
    ['votingDays', VOTING_RULE_LIMITS.votingDays.max],
  ] as const)('takes %s = %s, at the edge of its range', (rule, value) => {
    expect(
      VotingRules.restore([])
        .with(change(rule, '2027-01-01', value))
        .valueOn(rule, day('2027-01-01')),
    ).toBe(value);
  });

  it.each([
    ['votingMajority', VOTING_RULE_LIMITS.votingMajority.min - 1],
    ['votingMajority', VOTING_RULE_LIMITS.votingMajority.max + 1],
    ['votingDays', VOTING_RULE_LIMITS.votingDays.max + 1],
    ['votingDays', 7.5],
  ] as const)('refuses %s = %s', (rule, value) => {
    expect(() => VotingRules.restore([]).with(change(rule, '2027-01-01', value))).toThrow(
      withCode('VOTING_RULE_INVALID'),
    );
  });

  it('never rewrites the past: a change goes after the latest of its rule', () => {
    const rules = VotingRules.restore([change('votingDays', '2027-03-01', 20)]);

    expect(() => rules.with(change('votingDays', '2027-03-01', 25))).toThrow(
      withCode('RATE_CHANGE_NOT_LATEST'),
    );
    // Another rule has its own history.
    expect(
      rules.with(change('votingMajority', '2027-02-01', 8)).historyOf('votingMajority'),
    ).toHaveLength(1);
  });

  it('takes back one change, only of its rule and day', () => {
    const rules = VotingRules.restore([
      change('votingDays', '2027-01-01', 10),
      change('votingMajority', '2027-01-01', 7),
      change('votingDays', '2027-03-01', 20),
    ]);

    const without = rules.without('votingDays', day('2027-01-01'));

    expect(without.historyOf('votingDays').map((c) => c.value)).toEqual([20]);
    expect(without.historyOf('votingMajority').map((c) => c.value)).toEqual([7]);
    expect(() => rules.without('votingDays', day('2027-02-01'))).toThrow(
      withCode('RATE_CHANGE_NOT_FOUND'),
    );
  });

  it('knows its rules by name', () => {
    expect(isVotingRule('votingDays')).toBe(true);
    expect(isVotingRule('fee')).toBe(false);
  });
});
