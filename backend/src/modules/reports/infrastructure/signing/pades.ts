import { createHash, webcrypto } from 'node:crypto';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';
import { SignPdf } from '@signpdf/signpdf';
import { Signer, SUBFILTER_ETSI_CADES_DETACHED } from '@signpdf/utils';
import * as asn1js from 'asn1js';
import { PDFDocument } from 'pdf-lib';
import * as pkijs from 'pkijs';

// PAdES baseline signatures (ETSI EN 319 142) built from parts: @signpdf reserves the
// signature's place in the PDF and fills it, and pkijs writes the CMS that goes there,
// with the attributes PAdES asks for (ADR-0044).

const OID = {
  data: '1.2.840.113549.1.7.1',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  signatureTimeStampToken: '1.2.840.113549.1.9.16.2.14',
  sha256: '2.16.840.1.101.3.4.2.1',
} as const;

/**
 * Room for the CMS in the PDF, in bytes: the signature, the app's certificate and a
 * timestamp token with its authority's chain (DigiCert's is about 7 KB).
 */
const SIGNATURE_LENGTH = 16_384;

export const engine = new pkijs.CryptoEngine({
  name: 'node',
  crypto: webcrypto,
});

/** The app's signing identity: an RSA key and its X.509 certificate. */
export interface SigningIdentity {
  readonly key: webcrypto.CryptoKey;
  readonly certificate: pkijs.Certificate;
  /** The certificate as DER, whose hash the signature binds (signing-certificate-v2). */
  readonly certificateDer: Uint8Array;
}

/** Asks a timestamp authority to vouch for these bytes; null when it cannot. */
export type Timestamper = (data: Uint8Array) => Promise<Uint8Array | null>;

const sha256 = (data: Uint8Array) => new Uint8Array(createHash('sha256').update(data).digest());

/** Reads a PEM block's DER bytes. */
export function pemBody(pem: string): Uint8Array {
  return new Uint8Array(Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64'));
}

/** The identity from a PKCS#8 private key and its certificate, both PEM. */
export async function signingIdentity(
  keyPem: string,
  certificatePem: string,
): Promise<SigningIdentity> {
  const certificateDer = pemBody(certificatePem);
  const key = await webcrypto.subtle.importKey(
    'pkcs8',
    pemBody(keyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return { key, certificate: pkijs.Certificate.fromBER(certificateDer), certificateDer };
}

/** ESS signing-certificate-v2 (RFC 5035): SHA-256 is its default, so only the hash. */
function signingCertificateV2(certificateDer: Uint8Array): pkijs.Attribute {
  const hash = new asn1js.OctetString({ valueHex: sha256(certificateDer) });
  const essCertIdV2 = new asn1js.Sequence({ value: [hash] });
  return new pkijs.Attribute({
    type: OID.signingCertificateV2,
    values: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [essCertIdV2] })] })],
  });
}

/**
 * The CMS SignedData of PAdES B-B over the PDF's signed bytes, without signing-time (PAdES
 * puts the time in the signature dictionary), and B-T when the authority answers: its token
 * over the signature, as an unsigned attribute.
 */
class CadesSigner extends Signer {
  constructor(
    private readonly identity: SigningIdentity,
    private readonly timestamp: Timestamper,
  ) {
    super();
  }

  override async sign(signedBytes: Buffer): Promise<Buffer> {
    const { certificate, certificateDer, key } = this.identity;
    const signed = new pkijs.SignedData({
      version: 1,
      encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID.data }),
      signerInfos: [
        new pkijs.SignerInfo({
          version: 1,
          sid: new pkijs.IssuerAndSerialNumber({
            issuer: certificate.issuer,
            serialNumber: certificate.serialNumber,
          }),
          signedAttrs: new pkijs.SignedAndUnsignedAttributes({
            type: 0,
            attributes: [
              new pkijs.Attribute({
                type: OID.contentType,
                values: [new asn1js.ObjectIdentifier({ value: OID.data })],
              }),
              new pkijs.Attribute({
                type: OID.messageDigest,
                values: [new asn1js.OctetString({ valueHex: sha256(signedBytes) })],
              }),
              signingCertificateV2(certificateDer),
            ],
          }),
        }),
      ],
      certificates: [certificate],
    });
    await signed.sign(key, 0, 'SHA-256', undefined, engine);
    const signerInfo = signed.signerInfos[0]!;
    const token = await this.timestamp(signerInfo.signature.valueBlock.valueHexView);
    if (token) {
      signerInfo.unsignedAttrs = new pkijs.SignedAndUnsignedAttributes({
        type: 1,
        attributes: [
          new pkijs.Attribute({
            type: OID.signatureTimeStampToken,
            values: [asn1js.fromBER(token).result],
          }),
        ],
      });
    }
    const content = new pkijs.ContentInfo({
      contentType: pkijs.ContentInfo.SIGNED_DATA,
      content: signed.toSchema(true),
    });
    return Buffer.from(content.toSchema().toBER());
  }
}

/**
 * Signs a PDF as `name`: rewrites it with an invisible signature field (the page looks the
 * same) and fills the field with a CMS over every byte but the signature's own.
 */
export async function signPdf(
  pdf: Uint8Array,
  identity: SigningIdentity,
  details: { readonly reason: string; readonly name: string; readonly location: string },
  timestamp: Timestamper,
): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdf);
  pdflibAddPlaceholder({
    pdfDoc: document,
    reason: details.reason,
    contactInfo: '',
    name: details.name,
    location: details.location,
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
    signatureLength: SIGNATURE_LENGTH,
  });
  // Without object streams: @signpdf finds the placeholder in the PDF's plain text.
  const prepared = Buffer.from(await document.save({ useObjectStreams: false }));
  const signed = await new SignPdf().sign(prepared, new CadesSigner(identity, timestamp));
  return new Uint8Array(signed);
}

/** A DER integer is signed: clearing the top bit keeps a random nonce positive. */
const positive = (bytes: Uint8Array) => {
  bytes[0] = bytes[0]! & 0x7f;
  return bytes;
};

/** The RFC 3161 request for a SHA-256 of `data`, asking for the authority's certificate. */
export function timestampRequest(data: Uint8Array): Uint8Array {
  const request = new pkijs.TimeStampReq({
    version: 1,
    messageImprint: new pkijs.MessageImprint({
      hashAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: OID.sha256 }),
      hashedMessage: new asn1js.OctetString({ valueHex: sha256(data) }),
    }),
    certReq: true,
    nonce: new asn1js.Integer({ valueHex: positive(webcrypto.getRandomValues(new Uint8Array(8))) }),
  });
  return new Uint8Array(request.toSchema().toBER());
}

/** The token in an RFC 3161 response, or null if the authority did not grant one. */
export function timestampToken(response: Uint8Array): Uint8Array | null {
  const answer = pkijs.TimeStampResp.fromBER(response);
  // Granted, or granted with modifications; anything else is a refusal.
  const granted = [pkijs.PKIStatus.granted, pkijs.PKIStatus.grantedWithMods];
  if (!granted.includes(answer.status.status) || !answer.timeStampToken) return null;
  return new Uint8Array(answer.timeStampToken.toSchema().toBER());
}
