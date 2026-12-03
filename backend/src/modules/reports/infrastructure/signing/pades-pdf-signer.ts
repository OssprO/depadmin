import { webcrypto } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../platform/config/env.js';
import type { PdfSigner } from '../../application/index.js';
import {
  signingIdentity,
  type SigningIdentity,
  signPdf,
  timestampRequest,
  timestampToken,
  type Timestamper,
} from './pades.js';

/** How long a receipt waits for the timestamp before going out without it. */
const TIMESTAMP_TIMEOUT_MS = 5_000;

/** A PEM from the environment: as it is, or base64 of the file (one line, for `.env`). */
export function pemFromEnv(value: string): string {
  const text = value.includes('-----BEGIN') ? value : Buffer.from(value, 'base64').toString();
  return text.replace(/\\n/g, '\n');
}

/** RFC 3161 over HTTP: the request's DER in, the response's DER back. */
export function httpTimestamper(url: string, logger: Logger): Timestamper {
  return async (data) => {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/timestamp-query' },
        body: timestampRequest(data),
        signal: AbortSignal.timeout(TIMESTAMP_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const token = timestampToken(new Uint8Array(await response.arrayBuffer()));
      if (!token) throw new Error('the authority refused the request');
      return token;
    } catch (error) {
      // The signature still proves integrity; the issue in the books keeps its own time.
      logger.warn(`Receipt signed without a timestamp: ${String(error)}`);
      return null;
    }
  };
}

/**
 * Signs the receipts with the app's key and certificate (`RECEIPT_SIGNING_KEY`,
 * `RECEIPT_SIGNING_CERT`), timestamped by `RECEIPT_TSA_URL` (ADR-0044). Without a key it
 * returns the PDF unsigned, as in development; a key that does not match its certificate
 * stops the API from starting, so a bad secret never reaches a receipt.
 */
@Injectable()
export class PadesPdfSigner implements PdfSigner, OnModuleInit {
  private readonly logger = new Logger(PadesPdfSigner.name);
  private identity: SigningIdentity | null = null;
  private readonly timestamp: Timestamper;

  constructor(private readonly config: ConfigService<Env, true>) {
    const url = config.get('RECEIPT_TSA_URL', { infer: true });
    this.timestamp = url ? httpTimestamper(url, this.logger) : () => Promise.resolve(null);
  }

  async onModuleInit(): Promise<void> {
    const key = this.config.get('RECEIPT_SIGNING_KEY', { infer: true });
    const certificate = this.config.get('RECEIPT_SIGNING_CERT', { infer: true });
    if (!key || !certificate) {
      this.logger.warn('RECEIPT_SIGNING_KEY is not set: receipts go out unsigned');
      return;
    }
    this.identity = await signingIdentity(pemFromEnv(key), pemFromEnv(certificate));
    await assertMatches(this.identity);
    const expires = this.identity.certificate.notAfter.value;
    const days = Math.floor((expires.getTime() - Date.now()) / 86_400_000);
    if (days < 60) {
      // docs/OPERACION.md says how to renew it; readers flag receipts signed after it expires.
      this.logger.warn(
        `The receipts' certificate expires in ${days} days (${expires.toISOString()})`,
      );
    }
  }

  async sign(pdf: Uint8Array, reason: string): Promise<Uint8Array> {
    if (!this.identity) return pdf;
    return signPdf(
      pdf,
      this.identity,
      { reason, name: 'DepAdmin', location: 'Ciudad de México' },
      this.timestamp,
    );
  }
}

/** Signs a few bytes and checks them with the certificate's public key. */
async function assertMatches({ key, certificate }: SigningIdentity): Promise<void> {
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const publicKey = await webcrypto.subtle.importKey(
    'spki',
    certificate.subjectPublicKeyInfo.toSchema().toBER(),
    algorithm,
    false,
    ['verify'],
  );
  const probe = new TextEncoder().encode('depadmin');
  const signature = await webcrypto.subtle.sign(algorithm, key, probe);
  if (!(await webcrypto.subtle.verify(algorithm, publicKey, signature, probe))) {
    throw new Error('RECEIPT_SIGNING_KEY does not match RECEIPT_SIGNING_CERT');
  }
}
