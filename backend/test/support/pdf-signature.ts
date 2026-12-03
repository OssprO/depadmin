// A signing identity made on the fly, and a check of a PDF's signature as a reader does it,
// for the specs of the receipts' signature (ADR-0044).
import { createHash, webcrypto } from 'node:crypto';
import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import { engine } from '../../src/modules/reports/infrastructure/signing/pades.js';

const RSA = {
  name: 'RSASSA-PKCS1-v1_5',
  hash: 'SHA-256',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
};

const pem = (label: string, der: ArrayBuffer) =>
  `-----BEGIN ${label}-----\n${Buffer.from(der)
    .toString('base64')
    .replace(/(.{64})/g, '$1\n')}\n-----END ${label}-----\n`;

/** A fresh RSA key and a self-signed certificate for it, both PEM, as `.env` would hold them. */
export async function makeSigningKeys(commonName = 'DepAdmin Recibos (pruebas)') {
  const keys = await webcrypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
  const certificate = new pkijs.Certificate();
  certificate.version = 2;
  certificate.serialNumber = new asn1js.Integer({ value: 1 });
  const name = [
    new pkijs.AttributeTypeAndValue({
      type: '2.5.4.3',
      value: new asn1js.Utf8String({ value: commonName }),
    }),
  ];
  certificate.subject.typesAndValues = name;
  certificate.issuer.typesAndValues = name;
  certificate.notBefore.value = new Date(Date.now() - 86_400_000);
  certificate.notAfter.value = new Date(Date.now() + 365 * 86_400_000);
  await certificate.subjectPublicKeyInfo.importKey(keys.publicKey, engine);
  await certificate.sign(keys.privateKey, 'SHA-256', engine);
  return {
    key: pem('PRIVATE KEY', await webcrypto.subtle.exportKey('pkcs8', keys.privateKey)),
    certificate: pem('CERTIFICATE', certificate.toSchema().toBER()),
  };
}

/** What a PDF reader finds in a PDF's (only) signature. */
export interface PdfSignatureCheck {
  readonly subFilter: string;
  readonly reason: string;
  /** The CMS signature verifies over the signed bytes, with the certificate inside it. */
  readonly intact: boolean;
  /** The signed ranges cover the whole file but the signature itself. */
  readonly coversWholeFile: boolean;
  readonly signer: string;
  /** The signed attributes PAdES asks for, by OID. */
  readonly signedAttributes: readonly string[];
  readonly timestamped: boolean;
}

/** Null when the PDF has no signature. */
export async function checkPdfSignature(pdf: Uint8Array): Promise<PdfSignatureCheck | null> {
  const text = Buffer.from(pdf).toString('latin1');
  const range = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(text);
  if (!range) return null;
  const [a, b, c, d] = range.slice(1).map(Number) as [number, number, number, number];
  const signed = Buffer.concat([
    Buffer.from(pdf.subarray(a, a + b)),
    Buffer.from(pdf.subarray(c, c + d)),
  ]);
  const hex = text.slice(a + b + 1, c - 1).replace(/(00)+$/, '');
  const cms = pkijs.ContentInfo.fromBER(Buffer.from(hex, 'hex'));
  const signedData = new pkijs.SignedData({ schema: cms.content });
  const signerInfo = signedData.signerInfos[0]!;
  const digest = signerInfo.signedAttrs?.attributes.find(
    (attribute) => attribute.type === '1.2.840.113549.1.9.4',
  )?.values[0] as asn1js.OctetString | undefined;
  const digestMatches =
    digest !== undefined &&
    Buffer.from(digest.valueBlock.valueHexView).equals(
      createHash('sha256').update(signed).digest(),
    );
  const verified = await signedData
    .verify({ signer: 0, data: new Uint8Array(signed).buffer, checkChain: false }, engine)
    .catch(() => false);
  const certificate = signedData.certificates?.[0] as pkijs.Certificate;
  return {
    subFilter: /\/SubFilter\s*\/([\w.]+)/.exec(text)?.[1] ?? '',
    reason: /\/Reason\s*\(([^)]*)\)/.exec(text)?.[1] ?? '',
    intact: digestMatches && verified === true,
    coversWholeFile: a === 0 && c + d === pdf.length,
    signer: String(
      (certificate.subject.typesAndValues[0]?.value as asn1js.Utf8String).valueBlock.value,
    ),
    signedAttributes: signerInfo.signedAttrs?.attributes.map((attribute) => attribute.type) ?? [],
    timestamped:
      signerInfo.unsignedAttrs?.attributes.some(
        (attribute) => attribute.type === '1.2.840.113549.1.9.16.2.14',
      ) ?? false,
  };
}
