import { receiptVerificationSchema } from '@depadmin/shared';
import { queryOptions } from '@tanstack/react-query';
import { getJson } from '@/lib/http';

/** What the API says of a receipt's QR code (ADR-0044); public, without a session. */
export const receiptVerificationQuery = (folio: number, code: string) =>
  queryOptions({
    queryKey: ['receipt-verification', folio, code],
    queryFn: () =>
      getJson(
        `/receipts/verify?${new URLSearchParams({ folio: String(folio), code })}`,
        receiptVerificationSchema,
      ),
    // The answer only changes if the payment is corrected; no need to ask again.
    staleTime: Infinity,
    retry: false,
  });
