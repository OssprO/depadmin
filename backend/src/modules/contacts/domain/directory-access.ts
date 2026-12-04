import {
  type Actor,
  ForbiddenError,
  type GovernRequest,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';

const policy = new WriteAccessPolicy();

/**
 * Who reads the agenda (phase 34): the owners, and the superadmin, who gives support. Not a
 * read-only user (a tenant, a relative, an accountant): the neighbors' phones are for the
 * owners. It is the one reading closed to readers that is not the superadmin's alone.
 */
export function mayReadDirectory(actor: Actor): boolean {
  return actor.role !== 'READER';
}

export function assertMayReadDirectory(actor: Actor): void {
  if (!mayReadDirectory(actor)) {
    throw new ForbiddenError('OWNERS_ONLY', `User ${actor.userId} cannot read the agenda`);
  }
}

/**
 * Who edits it: the shift administrator, or whoever covers them those days (ADR-0045). The
 * superadmin is an auxiliary and does not (ADR-0031).
 */
export function editsDirectory(request: GovernRequest): boolean {
  return policy.governs(request);
}

/** `SHIFT_ADMIN_ONLY` for the superadmin and an owner without the shift, `READ_ONLY` for a reader. */
export function assertEditsDirectory(request: GovernRequest): void {
  if (request.actor.role === 'SUPERADMIN') {
    throw new ForbiddenError('SHIFT_ADMIN_ONLY', 'The superadmin does not edit the agenda');
  }
  policy.assertGoverns(request);
}
