import { describe, expect, it } from 'vitest';
import { receiptVerificationQuerySchema, receiptVerificationSchema } from './receipts.js';

const CODE = 'Q2hlY2sgdGhlIHJlY2VpcHQgZmluZ2VycHJpbnQgb2s';

describe('a receipt’s verification', () => {
  it('takes the folio and the 43-character fingerprint the QR code carries', () => {
    expect(receiptVerificationQuerySchema.parse({ folio: '12', code: CODE })).toEqual({
      folio: 12,
      code: CODE,
    });
    for (const bad of [
      { folio: '0', code: CODE },
      { folio: '12', code: CODE.slice(1) },
      { folio: '12', code: `${CODE.slice(1)}=` },
    ]) {
      expect(receiptVerificationQuerySchema.safeParse(bad).success).toBe(false);
    }
  });

  it('answers with the date and amount only when it is valid', () => {
    expect(receiptVerificationSchema.parse({ status: 'NOT_VALID' })).toEqual({
      status: 'NOT_VALID',
    });
    expect(
      receiptVerificationSchema.safeParse({ status: 'VALID', folio: 12, date: '2026-10-03' })
        .success,
    ).toBe(false);
  });
});
