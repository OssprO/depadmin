import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { Reform, ReformVote } from '../domain/index.js';

export const ReformAuditAction = {
  PUBLISHED: 'REFORM_PUBLISHED',
  VOTE_CAST: 'REFORM_VOTE_CAST',
  APPROVED: 'REFORM_APPROVED',
  REJECTED: 'REFORM_REJECTED',
  WITHDRAWN: 'REFORM_WITHDRAWN',
  OUTDATED: 'REFORM_OUTDATED',
  UPDATED: 'REFORM_UPDATED',
  APPLIED: 'REFORM_APPLIED',
  UNAPPLIED: 'REFORM_UNAPPLIED',
} as const;

/**
 * A reform in the audit log, from the day it is published: a draft is its proposer's own
 * and decides nothing, so it is not recorded (the log is read by everyone).
 */
export const REFORM_AUDIT: AuditSubject<Reform> = {
  entity: 'reform',
  id: (reform) => reform.id,
  label: (reform) => reform.title,
  snapshot: (reform) => ({
    document: reform.kind,
    baseVersion: reform.baseVersion,
    parameter: reform.change?.parameter ?? null,
    value: reform.change?.value ?? null,
    appliesFrom: reform.change ? String(reform.change.appliesFrom) : null,
    title: reform.title,
    reason: reform.reason,
    text: reform.text,
    status: reform.status,
    closesOn: reform.closesOn && String(reform.closesOn),
    majority: reform.majority,
    appliedFrom: reform.appliedFrom && String(reform.appliedFrom),
  }),
};

/** A depto's vote, under its reform: the record that the depto agreed, or did not. */
export const VOTE_AUDIT: AuditSubject<{ readonly reform: Reform; readonly vote: ReformVote }> = {
  entity: 'reform',
  id: ({ reform }) => reform.id,
  label: ({ reform }) => reform.title,
  snapshot: ({ vote }) => ({ unit: vote.unit.value, inFavor: vote.inFavor }),
};
