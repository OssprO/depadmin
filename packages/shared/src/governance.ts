import { z } from 'zod';
import { centavosSchema } from './books.js';
import type { RateNameValue } from './rates.js';
import { localDateSchema } from './units.js';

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
export const initialVersionRequestSchema = z.object({
  text: z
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
    }),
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

/** - `INITIAL`: transcribed from paper by the superadmin. Reforms come with phase 27. */
export const documentVersionOriginSchema = z.enum(['INITIAL']);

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
