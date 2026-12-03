import { z } from 'zod';
import { DOCUMENT_REASON_MAX_LENGTH, DOCUMENT_TEXT_MAX_LENGTH } from './governance.js';
import { roleSchema } from './auth.js';

// The platform's terms of use and privacy notice (phase 42, ADR-0042): written in the same
// small Markdown as the building's rules, but published by the superadmin, not voted, and
// accepted by every other account before it uses the app.

export const LEGAL_DOCUMENTS = ['TERMS_OF_USE', 'PRIVACY_NOTICE'] as const;
export const legalDocumentSchema = z.enum(LEGAL_DOCUMENTS);
export type LegalDocument = z.infer<typeof legalDocumentSchema>;

export const LEGAL_TEXT_MAX_LENGTH = DOCUMENT_TEXT_MAX_LENGTH;
export const LEGAL_SUMMARY_MAX_LENGTH = DOCUMENT_REASON_MAX_LENGTH;

const PLACEHOLDER = /\{\{[^{}]*\}\}/;

/** A legal text says everything as written: no `{{parámetros}}`, which would change it unseen. */
export const hasPlaceholders = (text: string): boolean => PLACEHOLDER.test(text);

/** `POST /api/legal/documents/:document/versions`. */
export const publishLegalVersionRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Escribe el texto')
    .max(LEGAL_TEXT_MAX_LENGTH, `Máximo ${LEGAL_TEXT_MAX_LENGTH} caracteres`)
    .refine((text) => !hasPlaceholders(text), 'Este texto no lleva {{parámetros}}'),
  /** What changed, e.g. «Primera versión» or «Se agrega el correo para los derechos ARCO». */
  summary: z
    .string()
    .trim()
    .min(1, 'Escribe qué cambia')
    .max(LEGAL_SUMMARY_MAX_LENGTH, `Máximo ${LEGAL_SUMMARY_MAX_LENGTH} caracteres`),
});
export type PublishLegalVersionRequest = z.infer<typeof publishLegalVersionRequestSchema>;

export const legalVersionSummarySchema = z.object({
  document: legalDocumentSchema,
  number: z.number().int().positive(),
  summary: z.string(),
  publishedAt: z.iso.datetime(),
});
export type LegalVersionSummary = z.infer<typeof legalVersionSummarySchema>;

export const legalVersionSchema = legalVersionSummarySchema.extend({ text: z.string() });
export type LegalVersion = z.infer<typeof legalVersionSchema>;

/** `GET /api/legal/documents/:document`, public: the version in force and every version. */
export const legalDocumentResponseSchema = z.object({
  document: legalDocumentSchema,
  /** Null until the superadmin publishes the first. */
  current: legalVersionSchema.nullable(),
  /** Newest first. */
  versions: z.array(legalVersionSummarySchema),
});
export type LegalDocumentResponse = z.infer<typeof legalDocumentResponseSchema>;

/** A document as the account asking must accept it. */
export const pendingLegalDocumentSchema = z.object({
  current: legalVersionSchema,
  /** The version it accepted before, to show what changed; null for its first time. */
  accepted: legalVersionSchema.nullable(),
});
export type PendingLegalDocument = z.infer<typeof pendingLegalDocumentSchema>;

/**
 * `GET /api/legal/acceptance`: what the caller has yet to accept, in the order of
 * `LEGAL_DOCUMENTS`; empty when nothing (or for the superadmin, who publishes them).
 */
export const termsStatusSchema = z.object({ pending: z.array(pendingLegalDocumentSchema) });
export type TermsStatus = z.infer<typeof termsStatusSchema>;

/**
 * `POST /api/legal/acceptance`: the versions the caller read, so a version published while
 * it was reading is never accepted unseen (409 `LEGAL_VERSION_OUTDATED`).
 */
export const acceptTermsRequestSchema = z.object({
  versions: z
    .array(z.object({ document: legalDocumentSchema, number: z.number().int().positive() }))
    .min(1)
    .max(LEGAL_DOCUMENTS.length)
    .refine(
      (versions) => new Set(versions.map((version) => version.document)).size === versions.length,
      'Cada documento una vez',
    ),
});
export type AcceptTermsRequest = z.infer<typeof acceptTermsRequestSchema>;

export const legalAcceptanceSchema = z.object({
  number: z.number().int().positive(),
  acceptedAt: z.iso.datetime(),
});
export type LegalAcceptance = z.infer<typeof legalAcceptanceSchema>;

/** `GET /api/legal/acceptances`, the superadmin's: who accepted which version, per account. */
export const legalAcceptancesResponseSchema = z.object({
  /** The versions in force; null before the first. */
  current: z.object({
    TERMS_OF_USE: z.number().int().positive().nullable(),
    PRIVACY_NOTICE: z.number().int().positive().nullable(),
  }),
  accounts: z.array(
    z.object({
      userId: z.uuid(),
      username: z.string(),
      role: roleSchema,
      unit: z.number().int().nullable(),
      disabled: z.boolean(),
      /** The latest version each document was accepted in; null for never. */
      accepted: z.object({
        TERMS_OF_USE: legalAcceptanceSchema.nullable(),
        PRIVACY_NOTICE: legalAcceptanceSchema.nullable(),
      }),
    }),
  ),
});
export type LegalAcceptancesResponse = z.infer<typeof legalAcceptancesResponseSchema>;
