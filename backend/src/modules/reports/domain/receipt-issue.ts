import type { Instant, UnitNumber } from '../../../shared-kernel/index.js';

/**
 * A payment's receipt as the shift administrator issued it (phase 32, ADR-0044): the
 * fingerprint of what it said then, who issued it and when. Issues are only added: a
 * payment corrected after its issue is issued again, and the earlier one stays.
 */
export interface ReceiptIssue {
  readonly id: string;
  readonly movementId: string;
  readonly folio: number;
  /** SHA-256 of what the receipt states, in base64url (`fingerprintOf`). */
  readonly fingerprint: string;
  readonly issuedAt: Instant;
  /** The shift administrator, or its delegate, and the depto they issued it for. */
  readonly issuedBy: { readonly userId: string; readonly unit: UnitNumber };
}

/**
 * Not issued yet; issued as it reads now; or changed after every issue (the payment was
 * corrected), so it needs a new one.
 */
export type ReceiptIssueState = 'NOT_ISSUED' | 'ISSUED' | 'CHANGED';

/** The issue that vouches for the receipt as it reads now: the one with its fingerprint. */
export function issueFor(
  issues: readonly ReceiptIssue[],
  fingerprint: string,
): ReceiptIssue | null {
  return issues.find((issue) => issue.fingerprint === fingerprint) ?? null;
}

export function issueStateOf(
  issues: readonly ReceiptIssue[],
  fingerprint: string,
): ReceiptIssueState {
  if (issues.length === 0) return 'NOT_ISSUED';
  return issueFor(issues, fingerprint) ? 'ISSUED' : 'CHANGED';
}

export interface ReceiptIssueRepository {
  /** Every issue of these payments, oldest first. */
  ofMovements(movementIds: readonly string[]): Promise<ReceiptIssue[]>;
  /** The issues under a folio, oldest first (one payment's: folios are never reused). */
  ofFolio(folio: number): Promise<ReceiptIssue[]>;
  /** Fails with `RECEIPT_ALREADY_ISSUED` if the payment has an issue with its fingerprint. */
  add(issue: ReceiptIssue): Promise<void>;
}

export const RECEIPT_ISSUE_REPOSITORY = Symbol('ReceiptIssueRepository');
