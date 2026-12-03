import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  ConflictError,
  creationOf,
  type Instant,
  type Money,
  type LocalDate,
  NotFoundError,
  UNIT_OF_WORK,
  type UnitOfWork,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import { type CashMovement, ReadCashbook } from '../../cashbook/application/index.js';
import { LoadShiftCalendar } from '../../shifts/application/index.js';
import {
  issueFor,
  RECEIPT_ISSUE_REPOSITORY,
  type ReceiptIssue,
  type ReceiptIssueRepository,
} from '../domain/index.js';
import { RECEIPT_ISSUE_AUDIT, ReceiptAuditAction } from './receipt-audit.js';
import { fingerprintOf } from './receipt-fingerprint.js';

const policy: WriteAccessPolicy = new WriteAccessPolicy();

/** A live depto payment with its folio: the only rows with a receipt. */
export function requireReceiptPayment(
  payment: CashMovement | null,
  id: string,
): CashMovement & { readonly receiptNumber: number } {
  if (
    !payment ||
    payment.isRemoved ||
    payment.category !== 'UNIT_PAYMENT' ||
    payment.receiptNumber === null
  ) {
    throw new NotFoundError('RECEIPT_NOT_FOUND', `No live depto payment ${id}`);
  }
  return payment as CashMovement & { readonly receiptNumber: number };
}

/**
 * The shift administrator confirms a payment's receipt with their session (phase 32,
 * ADR-0044): the issue keeps the fingerprint of what it says, who issued it and when, and
 * goes to the audit log. From then on the receipt carries its QR code. A payment corrected
 * after it is issued again; issuing what was already issued is a conflict.
 */
@Injectable()
export class IssueReceipt {
  constructor(
    @Inject(RECEIPT_ISSUE_REPOSITORY) private readonly issues: ReceiptIssueRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly cashbook: ReadCashbook,
    private readonly calendars: LoadShiftCalendar,
  ) {}

  async execute(actor: Actor, movementId: string): Promise<ReceiptIssue> {
    const payment = requireReceiptPayment(await this.cashbook.movement(movementId), movementId);
    const request = {
      actor,
      month: payment.month,
      today: this.clock.today(),
      responsibility: await this.calendars.execute(payment.month),
    };
    policy.assertCanIssueReceipt(request);
    const issue: ReceiptIssue = {
      id: randomUUID(),
      movementId: payment.id,
      folio: payment.receiptNumber,
      fingerprint: fingerprintOf(payment),
      issuedAt: this.clock.now(),
      issuedBy: { userId: request.actor.userId, unit: request.actor.unit },
    };
    await this.unitOfWork.run(async () => {
      if (issueFor(await this.issues.ofMovements([payment.id]), issue.fingerprint)) {
        throw new ConflictError(
          'RECEIPT_ALREADY_ISSUED',
          `Receipt ${issue.folio} is already issued as it reads`,
        );
      }
      await this.issues.add(issue);
      await this.audit.record(
        actor,
        creationOf(RECEIPT_ISSUE_AUDIT, ReceiptAuditAction.ISSUED, issue),
      );
    });
    return issue;
  }
}

/** What the public page answers about a receipt's QR code (ADR-0044). */
export type ReceiptVerification =
  | {
      readonly status: 'VALID';
      readonly folio: number;
      readonly date: LocalDate;
      readonly amount: Money;
      readonly issuedAt: Instant;
    }
  | { readonly status: 'CHANGED' | 'CANCELLED'; readonly folio: number }
  | { readonly status: 'NOT_VALID' };

const sameCode = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Checks a receipt's folio and fingerprint, for anyone, without a session: valid when an
 * issue vouches for it and the payment still says it; changed when the payment was
 * corrected after; cancelled when it was removed. A folio that does not exist answers as a
 * fingerprint that does not match, so the page cannot be used to find folios. It says the
 * date and amount, never names or deptos.
 */
@Injectable()
export class VerifyReceipt {
  constructor(
    @Inject(RECEIPT_ISSUE_REPOSITORY) private readonly issues: ReceiptIssueRepository,
    private readonly cashbook: ReadCashbook,
  ) {}

  async execute(folio: number, code: string): Promise<ReceiptVerification> {
    const issue = (await this.issues.ofFolio(folio)).find((i) => sameCode(i.fingerprint, code));
    if (!issue) return { status: 'NOT_VALID' };
    const payment = await this.cashbook.movement(issue.movementId);
    if (!payment || payment.isRemoved) return { status: 'CANCELLED', folio };
    if (fingerprintOf(payment) !== issue.fingerprint) return { status: 'CHANGED', folio };
    return {
      status: 'VALID',
      folio,
      date: payment.date,
      amount: payment.amount,
      issuedAt: issue.issuedAt,
    };
  }
}
