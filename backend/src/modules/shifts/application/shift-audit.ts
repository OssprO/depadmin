import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { ShiftDelegation, TemporaryDelegation } from '../domain/index.js';

export const DelegationAuditAction = {
  CREATED: 'SHIFT_DELEGATION_CREATED',
  CANCELLED: 'SHIFT_DELEGATION_CANCELLED',
} as const;

/** A delegation in the audit log, labelled e.g. "502 → 501" (its months are a field). */
export const DELEGATION_AUDIT: AuditSubject<ShiftDelegation> = {
  entity: 'shift_delegation',
  id: (delegation) => delegation.id,
  label: (d) => `${d.originalUnit} → ${d.delegateUnit}`,
  snapshot: (delegation) => ({
    months: String(delegation.months),
    originalUnit: delegation.originalUnit.value,
    delegateUnit: delegation.delegateUnit.value,
    reason: delegation.reason,
    active: delegation.isActive,
  }),
};

export const TemporaryDelegationAuditAction = {
  REQUESTED: 'TEMPORARY_DELEGATION_REQUESTED',
  ACCEPTED: 'TEMPORARY_DELEGATION_ACCEPTED',
  REJECTED: 'TEMPORARY_DELEGATION_REJECTED',
  WITHDRAWN: 'TEMPORARY_DELEGATION_WITHDRAWN',
  ENDED: 'TEMPORARY_DELEGATION_ENDED',
} as const;

/**
 * A temporary delegation (ADR-0045), labelled «401 → 302». No reason is asked or kept: it is
 * an emergency, and every user reads the log.
 */
export const TEMPORARY_DELEGATION_AUDIT: AuditSubject<TemporaryDelegation> = {
  entity: 'temporary_delegation',
  id: (delegation) => delegation.id,
  label: (d) => `${d.administratorUnit} → ${d.delegateUnit}`,
  snapshot: (delegation) => ({
    administratorUnit: delegation.administratorUnit.value,
    delegateUnit: delegation.delegateUnit.value,
    startsOn: String(delegation.startsOn),
    endsOn: delegation.endsOn && String(delegation.endsOn),
    status: delegation.status,
    endedBy: delegation.endedBy,
  }),
};
