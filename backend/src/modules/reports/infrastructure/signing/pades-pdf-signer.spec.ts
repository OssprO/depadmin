import { describe, expect, it } from 'vitest';
import { configOf, rendererConfig } from '../../../../../test/support/config.js';
import { checkPdfSignature, makeSigningKeys } from '../../../../../test/support/pdf-signature.js';
import { YearMonth } from '../../../../shared-kernel/index.js';
import { payment, pesos } from '../../../cashbook/domain/testing.js';
import { admin } from '../../../shifts/application/testing.js';
import { booksFixture } from '../../application/testing.js';
import { ReactPdfReportRenderer } from '../pdf/react-pdf-report-renderer.js';
import { PadesPdfSigner, pemFromEnv } from './pades-pdf-signer.js';

/** A receipt as the app renders it, before signing. */
async function receiptPdf(): Promise<Uint8Array> {
  const fx = booksFixture('2026-10-03');
  await fx.setStart.execute(admin, { month: YearMonth.parse('2026-09'), openingBalance: pesos(0) });
  await fx.open.execute(admin, YearMonth.parse('2026-10'));
  const { id } = await fx.add.execute(admin, payment('2026-10-03', 401, 700));
  return new ReactPdfReportRenderer(rendererConfig).renderReceipt(
    await fx.accountDocuments.receiptOf(id),
  );
}

async function signer(env: Record<string, string>): Promise<PadesPdfSigner> {
  const pades = new PadesPdfSigner(configOf({ RECEIPT_TSA_URL: '', ...env }));
  await pades.onModuleInit();
  return pades;
}

describe('PadesPdfSigner', () => {
  it('signs a receipt as PAdES, which a reader finds intact over the whole file', async () => {
    const keys = await makeSigningKeys();
    const pades = await signer({
      RECEIPT_SIGNING_KEY: keys.key,
      // As the VPS's .env holds it: the PEM file in base64, on one line.
      RECEIPT_SIGNING_CERT: Buffer.from(keys.certificate).toString('base64'),
    });

    const signed = await pades.sign(await receiptPdf(), 'Recibo de pago folio 0001');
    const check = await checkPdfSignature(signed);

    expect(check).toMatchObject({
      subFilter: 'ETSI.CAdES.detached',
      reason: 'Recibo de pago folio 0001',
      intact: true,
      coversWholeFile: true,
      signer: 'DepAdmin Recibos (pruebas)',
      timestamped: false,
    });
    // content-type, message-digest and signing-certificate-v2; no signing-time (PAdES).
    expect(check!.signedAttributes).toEqual([
      '1.2.840.113549.1.9.3',
      '1.2.840.113549.1.9.4',
      '1.2.840.113549.1.9.16.2.47',
    ]);
  }, 30_000);

  it('tells a receipt changed after it was signed', async () => {
    const keys = await makeSigningKeys();
    const pades = await signer({
      RECEIPT_SIGNING_KEY: keys.key,
      RECEIPT_SIGNING_CERT: keys.certificate,
    });
    const signed = await pades.sign(await receiptPdf(), 'Recibo de pago folio 0001');

    // One byte of the page, changed after the signature.
    const tampered = Buffer.from(signed);
    tampered[200] = tampered[200]! ^ 0x01;

    expect((await checkPdfSignature(tampered))!.intact).toBe(false);
    expect((await checkPdfSignature(signed))!.intact).toBe(true);
  }, 30_000);

  it('goes out signed without a timestamp when the authority does not answer', async () => {
    const keys = await makeSigningKeys();
    const pades = await signer({
      RECEIPT_SIGNING_KEY: keys.key,
      RECEIPT_SIGNING_CERT: keys.certificate,
      // Nothing listens there.
      RECEIPT_TSA_URL: 'http://127.0.0.1:9/tsa',
    });

    const check = await checkPdfSignature(await pades.sign(await receiptPdf(), 'Recibo'));

    expect(check).toMatchObject({ intact: true, timestamped: false });
  }, 30_000);

  it('leaves the receipt unsigned without a key, as in development', async () => {
    const pdf = await receiptPdf();

    const pades = await signer({ RECEIPT_SIGNING_KEY: '', RECEIPT_SIGNING_CERT: '' });

    expect(await pades.sign(pdf, 'Recibo')).toBe(pdf);
    expect(await checkPdfSignature(pdf)).toBeNull();
  }, 30_000);

  it('refuses to start with a key that is not its certificate’s', async () => {
    const [one, other] = await Promise.all([makeSigningKeys(), makeSigningKeys()]);

    await expect(
      signer({ RECEIPT_SIGNING_KEY: one.key, RECEIPT_SIGNING_CERT: other.certificate }),
    ).rejects.toThrow(/does not match/);
  }, 30_000);

  it('reads a PEM from the environment as it is, with escaped newlines, or in base64', () => {
    const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';

    expect(pemFromEnv(pem)).toBe(pem);
    expect(pemFromEnv(pem.replace(/\n/g, '\\n'))).toBe(pem);
    expect(pemFromEnv(Buffer.from(pem).toString('base64'))).toBe(pem);
  });
});
