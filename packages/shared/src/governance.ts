import { z } from 'zod';
import { centavosSchema } from './books.js';
import type { RateNameValue } from './rates.js';
import { localDateSchema, unitNumberSchema } from './units.js';

// The building's written rules (phase 26, ADR-0037): the house rules and the agreements on
// how it is run, each a series of versions. The first is transcribed from paper by the
// superadmin; later ones come from reforms the owners vote on (phase 27).

export const DOCUMENT_KINDS = ['HOUSE_RULES', 'AGREEMENTS'] as const;
export const documentKindSchema = z.enum(DOCUMENT_KINDS);
export type DocumentKind = z.infer<typeof documentKindSchema>;

export const DOCUMENT_TEXT_MAX_LENGTH = 50_000;
export const DOCUMENT_REASON_MAX_LENGTH = 300;

/**
 * The amounts a document quotes instead of writing them: `{{cuota}}` reads the fee in force,
 * so changing a rate never leaves the text behind.
 */
export const DOCUMENT_PARAMETERS = {
  cuota: 'maintenanceFee',
  limpieza: 'cleaningPerVisit',
  basura: 'garbageWeekly',
  multa: 'shiftSkipPenalty',
} as const satisfies Record<string, RateNameValue>;
export type DocumentParameter = keyof typeof DOCUMENT_PARAMETERS;
export const DOCUMENT_PARAMETER_NAMES = Object.keys(DOCUMENT_PARAMETERS) as DocumentParameter[];

const PARAMETER = /\{\{\s*([^{}]*?)\s*\}\}/g;

const isParameter = (name: string): name is DocumentParameter =>
  Object.hasOwn(DOCUMENT_PARAMETERS, name);

/** The parameters a text quotes that do not exist, each once, in order. */
export function unknownParameters(text: string): string[] {
  const names = [...text.matchAll(PARAMETER)].map((match) => match[1] ?? '');
  return [...new Set(names.filter((name) => !isParameter(name)))];
}

export type DocumentInline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'parameter'; readonly name: DocumentParameter };

/**
 * A document as plain blocks, for the screen and the PDF alike: no HTML is ever produced
 * from the text, so nothing in it can run.
 */
export type DocumentBlock =
  | { readonly kind: 'section'; readonly id: string; readonly title: string }
  | { readonly kind: 'paragraph'; readonly content: readonly DocumentInline[] }
  | { readonly kind: 'list'; readonly items: readonly (readonly DocumentInline[])[] };

/** Text with its `{{parámetros}}` apart; an unknown one stays as written. */
export function inlinesOf(text: string): DocumentInline[] {
  const parts: DocumentInline[] = [];
  let last = 0;
  for (const match of text.matchAll(PARAMETER)) {
    const name = match[1] ?? '';
    if (!isParameter(name)) continue;
    if (match.index > last) parts.push({ kind: 'text', text: text.slice(last, match.index) });
    parts.push({ kind: 'parameter', name });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

const SECTION = /^#{1,6}\s+(.*)$/;
// «- regla», «* regla», «• regla», and «-regla» as Word leaves it.
const ITEM = /^[-*•]\s*(?=\S)(.*)$/;

/**
 * A small Markdown: `## Apartado` starts a section, `- ` a rule of a list, and anything else
 * is a paragraph. A line right after a rule continues it; a blank line ends a paragraph.
 */
export function parseDocument(text: string): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  let paragraph: string[] | null = null;
  let items: string[] | null = null;
  let itemOpen = false;
  let sections = 0;

  const closeParagraph = () => {
    if (paragraph) blocks.push({ kind: 'paragraph', content: inlinesOf(paragraph.join(' ')) });
    paragraph = null;
  };
  const closeList = () => {
    if (items) blocks.push({ kind: 'list', items: items.map(inlinesOf) });
    items = null;
    itemOpen = false;
  };

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const section = SECTION.exec(line);
    const item = ITEM.exec(line);
    if (line === '') {
      closeParagraph();
      itemOpen = false;
    } else if (section) {
      closeParagraph();
      closeList();
      sections += 1;
      blocks.push({ kind: 'section', id: `apartado-${sections}`, title: section[1]?.trim() ?? '' });
    } else if (item) {
      closeParagraph();
      items ??= [];
      items.push(item[1]?.trim() ?? '');
      itemOpen = true;
    } else if (itemOpen && items) {
      items[items.length - 1] += ` ${line}`;
    } else {
      closeList();
      paragraph ??= [];
      paragraph.push(line);
    }
  }
  closeParagraph();
  closeList();
  return blocks;
}

/** `PUT /api/documents/:kind/initial`: the superadmin's transcription, or its correction. */
/** A document's whole text: the small Markdown, with only parameters that exist. */
const documentTextSchema = z
  .string()
  .trim()
  .min(1, 'Escribe el texto')
  .max(DOCUMENT_TEXT_MAX_LENGTH, `Máximo ${DOCUMENT_TEXT_MAX_LENGTH} caracteres`)
  .superRefine((text, context) => {
    const unknown = unknownParameters(text);
    if (unknown.length > 0) {
      context.addIssue({
        code: 'custom',
        message: `No existe ${unknown.map((name) => `{{${name}}}`).join(', ')}. Usa ${DOCUMENT_PARAMETER_NAMES.map((name) => `{{${name}}}`).join(', ')}.`,
      });
    }
  });

export const initialVersionRequestSchema = z.object({
  text: documentTextSchema,
  /** The day it took effect: the meeting that agreed it, for a transcription. */
  effectiveFrom: localDateSchema,
  /** Where it comes from, e.g. «Minuta de la reunión del 14 de enero de 2023». */
  reason: z
    .string()
    .trim()
    .min(1, 'Escribe de dónde sale')
    .max(DOCUMENT_REASON_MAX_LENGTH, `Máximo ${DOCUMENT_REASON_MAX_LENGTH} caracteres`),
});
export type InitialVersionRequest = z.infer<typeof initialVersionRequestSchema>;

/**
 * - `INITIAL`: transcribed from paper by the superadmin.
 * - `REFORM`: a reform the owners approved by vote (phase 27).
 */
export const documentVersionOriginSchema = z.enum(['INITIAL', 'REFORM']);

export const documentVersionSummarySchema = z.object({
  number: z.number().int().positive(),
  effectiveFrom: localDateSchema,
  /** Its last day in force; null for the one in force. */
  validUntil: localDateSchema.nullable(),
  reason: z.string(),
  origin: documentVersionOriginSchema,
  recordedAt: z.iso.datetime(),
});
export type DocumentVersionSummary = z.infer<typeof documentVersionSummarySchema>;

/** `GET /api/documents/:kind/versions/:number`. */
export const documentVersionSchema = documentVersionSummarySchema.extend({
  text: z.string(),
  /**
   * What each parameter read while the version was in force (today, for the current one),
   * in centavos; null before the rates were set.
   */
  parameters: z.record(
    z.enum(DOCUMENT_PARAMETER_NAMES as [DocumentParameter, ...DocumentParameter[]]),
    centavosSchema.nullable(),
  ),
});
export type DocumentVersion = z.infer<typeof documentVersionSchema>;

/** `GET /api/documents/:kind`: the version in force and the list of them all. */
export const governingDocumentSchema = z.object({
  kind: documentKindSchema,
  current: documentVersionSchema.nullable(),
  /** Newest first. */
  versions: z.array(documentVersionSummarySchema),
  /** The superadmin, while there is no version or only the initial one. */
  canSetInitial: z.boolean(),
});
export type GoverningDocument = z.infer<typeof governingDocumentSchema>;

// Reforms (phase 27, ADR-0038): a proposed new version of a document, approved by vote.

export const REFORM_TITLE_MAX_LENGTH = 100;

/** `POST /api/documents/:kind/reforms` and `PUT /api/reforms/:id`: a draft's content. */
export const reformDraftRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Escribe un título')
    .max(REFORM_TITLE_MAX_LENGTH, `Máximo ${REFORM_TITLE_MAX_LENGTH} caracteres`),
  reason: z
    .string()
    .trim()
    .min(1, 'Escribe por qué se propone')
    .max(DOCUMENT_REASON_MAX_LENGTH, `Máximo ${DOCUMENT_REASON_MAX_LENGTH} caracteres`),
  text: documentTextSchema,
});
export type ReformDraftRequest = z.infer<typeof reformDraftRequestSchema>;

/**
 * - `DRAFT`: its proposer is still writing it; nobody else sees it.
 * - `VOTING`: published, open to the owners' votes until it closes.
 * - `APPROVED`: reached the majority; it is the document's new version.
 * - `REJECTED`: could no longer reach the majority, or closed without it.
 * - `WITHDRAWN`: its proposer took it back.
 * - `OUTDATED`: another reform of the document was approved first; its proposer updates it.
 */
export const reformStatusSchema = z.enum([
  'DRAFT',
  'VOTING',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'OUTDATED',
]);
export type ReformStatus = z.infer<typeof reformStatusSchema>;

/** `POST /api/reforms/:id/votes`: a depto's vote, by its owner. It cannot be changed. */
export const voteRequestSchema = z.object({ inFavor: z.boolean() });
export type VoteRequest = z.infer<typeof voteRequestSchema>;

export const reformTallySchema = z.object({
  inFavor: z.number().int().nonnegative(),
  against: z.number().int().nonnegative(),
  /** Active deptos that have not voted. */
  pending: z.number().int().nonnegative(),
  /** Deptos that cannot vote; they count among the ten, as not approving. */
  inactive: z.number().int().nonnegative(),
});
export type ReformTally = z.infer<typeof reformTallySchema>;

export const reformSummarySchema = z.object({
  id: z.uuid(),
  kind: documentKindSchema,
  title: z.string(),
  status: reformStatusSchema,
  /** The version its text starts from. */
  baseVersion: z.number().int().positive(),
  proposerUnit: unitNumberSchema,
  publishedAt: z.iso.datetime().nullable(),
  /** The last day to vote. */
  closesOn: localDateSchema.nullable(),
  decidedAt: z.iso.datetime().nullable(),
  tally: reformTallySchema,
});
export type ReformSummary = z.infer<typeof reformSummarySchema>;

/** A depto in the vote: public, like a list of signatures (question 26). */
export const reformVoteRowSchema = z.object({
  unit: unitNumberSchema,
  active: z.boolean(),
  vote: z.object({ inFavor: z.boolean(), votedAt: z.iso.datetime() }).nullable(),
});
export type ReformVoteRow = z.infer<typeof reformVoteRowSchema>;

/** `GET /api/reforms/:id`. */
export const reformSchema = reformSummarySchema.extend({
  reason: z.string(),
  text: z.string(),
  /** The text of the version it starts from, to compare. */
  baseText: z.string(),
  /** In favor needed, fixed when it was published. */
  majority: z.number().int().positive().nullable(),
  /** The version it became, once approved. */
  resultingVersion: z.number().int().positive().nullable(),
  votes: z.array(reformVoteRowSchema),
  can: z.object({
    edit: z.boolean(),
    publish: z.boolean(),
    withdraw: z.boolean(),
    update: z.boolean(),
    vote: z.boolean(),
  }),
});
export type Reform = z.infer<typeof reformSchema>;

/** `GET /api/documents/:kind/reforms`: newest first; drafts only to their proposer. */
export const reformsResponseSchema = z.object({
  /** The shift administrator, while the document has a version to reform. */
  canPropose: z.boolean(),
  reforms: z.array(reformSummarySchema),
});
export type ReformsResponse = z.infer<typeof reformsResponseSchema>;

/** `GET /api/reforms/pending`: what the caller's depto has yet to vote on. */
export const pendingVotesSchema = z.array(
  z.object({
    id: z.uuid(),
    kind: documentKindSchema,
    title: z.string(),
    closesOn: localDateSchema,
  }),
);
export type PendingVotes = z.infer<typeof pendingVotesSchema>;
