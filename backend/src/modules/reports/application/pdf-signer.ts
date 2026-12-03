/**
 * Port: signs a PDF as the app (phase 32, ADR-0044), with PAdES and a timestamp, so any PDF
 * reader can check it was not changed after. Without a key configured it returns the PDF as
 * it is, as email does without SMTP.
 */
export interface PdfSigner {
  /** `reason` is what the signature says it is for («Recibo de pago folio 0012»). */
  sign(pdf: Uint8Array, reason: string): Promise<Uint8Array>;
}

export const PDF_SIGNER = Symbol('PdfSigner');
