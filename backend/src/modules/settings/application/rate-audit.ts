import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { RateChange, RateName, VotingRuleChange } from '../domain/index.js';

export const RateAuditAction = {
  SCHEDULED: 'RATE_CHANGE_SCHEDULED',
  WITHDRAWN: 'RATE_CHANGE_WITHDRAWN',
} as const;

/** One change of one rate. */
export interface RateChangeEntry extends RateChange {
  readonly rate: RateName;
}

/** A rate change in the audit log, labelled by the month it applies from, e.g. "2027-01". */
export const RATE_CHANGE_AUDIT: AuditSubject<RateChangeEntry> = {
  entity: 'rate_change',
  id: ({ rate, effectiveFrom }) => `${rate}:${effectiveFrom}`,
  label: ({ effectiveFrom }) => String(effectiveFrom.yearMonth),
  snapshot: ({ rate, effectiveFrom, amount, agreement }) => ({
    rate,
    effectiveFrom: String(effectiveFrom),
    amount: amount.centavos,
    agreedOn: agreement ? String(agreement.on) : null,
    agreement: agreement?.summary ?? null,
  }),
};

export const VotingRuleAuditAction = {
  SCHEDULED: 'VOTING_RULE_SCHEDULED',
  WITHDRAWN: 'VOTING_RULE_WITHDRAWN',
} as const;

/** A change of a rule of the votes, labelled like a rate change by its month. */
export const VOTING_RULE_AUDIT: AuditSubject<VotingRuleChange> = {
  entity: 'voting_rule_change',
  id: ({ rule, effectiveFrom }) => `${rule}:${effectiveFrom}`,
  label: ({ effectiveFrom }) => String(effectiveFrom.yearMonth),
  snapshot: ({ rule, effectiveFrom, value, agreement }) => ({
    rule,
    effectiveFrom: String(effectiveFrom),
    value,
    agreedOn: String(agreement.on),
    agreement: agreement.summary,
  }),
};
