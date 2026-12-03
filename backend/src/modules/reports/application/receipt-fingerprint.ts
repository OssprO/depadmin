import { createHash } from 'node:crypto';
import type { CashMovement } from '../../cashbook/application/index.js';

/** Bumped if what a fingerprint covers ever changes, so old and new never collide. */
const VERSION = 'depadmin-receipt-v1';

/**
 * What a receipt states that the payment itself records, in a fixed order: its folio, depto,
 * date, amount, how it was paid and its observations. Not what it covered or the balance
 * after it: those are readings of the account, which an earlier payment's correction may
 * change without this one changing. The PDF's signature covers everything printed.
 */
export function receiptStatement(payment: CashMovement): string {
  const { details } = payment;
  return JSON.stringify([
    VERSION,
    payment.receiptNumber,
    details.unit?.value ?? null,
    String(details.date),
    details.amount.centavos,
    details.paymentMethod ?? null,
    details.description,
  ]);
}

/**
 * The receipt's fingerprint (phase 32, ADR-0044): SHA-256 of `receiptStatement`, in
 * base64url (43 characters), as the QR code carries it. Change one fact and it no longer
 * matches.
 */
export function fingerprintOf(payment: CashMovement): string {
  return createHash('sha256').update(receiptStatement(payment)).digest('base64url');
}

/** The verification page's path for a receipt, from the app's address. */
export function verificationPath(folio: number, fingerprint: string): string {
  return `/verificar/${folio}/${fingerprint}`;
}
