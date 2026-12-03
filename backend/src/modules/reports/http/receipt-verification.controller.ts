import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  type ReceiptVerification,
  type ReceiptVerificationQuery,
  receiptVerificationQuerySchema,
} from '@depadmin/shared';
import { Public } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { VerifyReceipt } from '../application/index.js';

/**
 * Plenty for someone checking the receipts they hold, per IP (one household); too few to
 * try fingerprints, which cannot be guessed at any rate anyway.
 */
export const RECEIPT_VERIFICATIONS_PER_MINUTE = 10;

/**
 * `GET /api/receipts/verify?folio=&code=` (ADR-0044): what a receipt's QR code leads to,
 * without a session. It answers whether the folio and fingerprint match an issued receipt
 * that still says what the books do, with its date and amount, and nothing about anyone.
 */
@Public()
@Controller('receipts')
export class ReceiptVerificationController {
  constructor(private readonly verifyReceipt: VerifyReceipt) {}

  @Get('verify')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: RECEIPT_VERIFICATIONS_PER_MINUTE, ttl: 60_000 } })
  async verify(
    @Query(new ZodValidationPipe(receiptVerificationQuerySchema)) query: ReceiptVerificationQuery,
  ): Promise<ReceiptVerification> {
    const result = await this.verifyReceipt.execute(query.folio, query.code);
    if (result.status !== 'VALID') return result;
    return {
      status: 'VALID',
      folio: result.folio,
      date: String(result.date),
      amount: result.amount.centavos,
      issuedAt: String(result.issuedAt),
    };
  }
}
