import { z } from 'zod';
import { centavosSchema } from './books.js';
import { localDateSchema } from './units.js';

/**
 * A receipt's fingerprint: the SHA-256 of what it states, in base64url (43 characters).
 * The QR code carries it with the folio.
 */
export const receiptFingerprintSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** `GET /api/receipts/verify`: the folio and fingerprint a receipt's QR code carries. */
export const receiptVerificationQuerySchema = z.object({
  folio: z.coerce.number().int().positive().max(999_999),
  code: receiptFingerprintSchema,
});
export type ReceiptVerificationQuery = z.infer<typeof receiptVerificationQuerySchema>;

/**
 * What the public verification page answers, without names or deptos. A folio that does not
 * exist and a fingerprint that does not match answer the same (`NOT_VALID`), so the page
 * cannot be used to find folios.
 */
export const receiptVerificationSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('VALID'),
    folio: z.number().int().positive(),
    /** The payment's date and amount, to compare with the paper. */
    date: localDateSchema,
    amount: centavosSchema,
    /** When the shift administrator issued it. */
    issuedAt: z.iso.datetime(),
  }),
  /** It was issued, but the payment was corrected later: it no longer says what the books do. */
  z.object({ status: z.literal('CHANGED'), folio: z.number().int().positive() }),
  /** It was issued, but its payment was removed from the books. */
  z.object({ status: z.literal('CANCELLED'), folio: z.number().int().positive() }),
  z.object({ status: z.literal('NOT_VALID') }),
]);
export type ReceiptVerification = z.infer<typeof receiptVerificationSchema>;
