import {
  type Actor,
  ConflictError,
  type Instant,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/index.js';

/** The platform's documents, which every account but the superadmin accepts (ADR-0042). */
export const LEGAL_DOCUMENTS = ['TERMS_OF_USE', 'PRIVACY_NOTICE'] as const;
export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

export const LEGAL_TEXT_MAX_LENGTH = 50_000;
export const LEGAL_SUMMARY_MAX_LENGTH = 300;

const PLACEHOLDER = /\{\{[^{}]*\}\}/;

/** A version as published: never changed afterwards, since acceptances point at it. */
export interface LegalVersion {
  readonly document: LegalDocument;
  readonly number: number;
  readonly text: string;
  /** What changed, e.g. «Primera versión». */
  readonly summary: string;
  readonly publishedAt: Instant;
  readonly publishedBy: string;
}

export interface LegalDraft {
  readonly text: string;
  readonly summary: string;
}

/** An account accepted a version of a document. */
export interface Acceptance {
  readonly userId: string;
  readonly document: LegalDocument;
  readonly version: number;
  readonly acceptedAt: Instant;
}

/** A version an account says it read, and accepts. */
export interface ReadVersion {
  readonly document: LegalDocument;
  readonly number: number;
}

/** The latest version each document was accepted in, by an account. */
export type AcceptedVersions = ReadonlyMap<LegalDocument, number>;

/**
 * The next version of a document: its text as kept (trimmed, Unix line ends) says everything
 * as written, so it has no `{{parámetros}}`, and it differs from the one in force, since a
 * version asks everyone to accept again.
 */
export function nextVersion(
  document: LegalDocument,
  current: LegalVersion | null,
  draft: LegalDraft,
  publisher: Actor,
  at: Instant,
): LegalVersion {
  const text = draft.text.replace(/\r\n?/g, '\n').trim();
  if (text === '' || text.length > LEGAL_TEXT_MAX_LENGTH) {
    throw new ValidationError(
      'LEGAL_TEXT_INVALID',
      `The text must have 1 to ${LEGAL_TEXT_MAX_LENGTH} characters`,
    );
  }
  if (PLACEHOLDER.test(text)) {
    throw new ValidationError('LEGAL_TEXT_HAS_PARAMETERS', 'A legal text has no {{parameters}}');
  }
  const summary = draft.summary.trim();
  if (summary === '' || summary.length > LEGAL_SUMMARY_MAX_LENGTH) {
    throw new ValidationError(
      'LEGAL_SUMMARY_INVALID',
      `The summary must have 1 to ${LEGAL_SUMMARY_MAX_LENGTH} characters`,
    );
  }
  if (current && current.text === text) {
    throw new ConflictError(
      'LEGAL_TEXT_UNCHANGED',
      `Version ${current.number} of ${document} already says this`,
    );
  }
  return {
    document,
    number: (current?.number ?? 0) + 1,
    text,
    summary,
    publishedAt: at,
    publishedBy: publisher.userId,
  };
}

/** The superadmin publishes them, as the one responsible for the software, and never accepts. */
export const mustAcceptTerms = (actor: Actor): boolean => actor.role !== 'SUPERADMIN';

/**
 * The versions in force an account has not accepted, in the order of `LEGAL_DOCUMENTS`. A
 * document with no version yet asks nothing.
 */
export function pendingVersions(
  actor: Actor,
  current: readonly LegalVersion[],
  accepted: AcceptedVersions,
): LegalVersion[] {
  if (!mustAcceptTerms(actor)) return [];
  return LEGAL_DOCUMENTS.flatMap((document) => {
    const version = current.find((candidate) => candidate.document === document);
    return version && (accepted.get(document) ?? 0) < version.number ? [version] : [];
  });
}

/**
 * What an account accepts with «Acepto»: every version it has pending, each exactly the one it
 * read. A version published while it was reading fails with `LEGAL_VERSION_OUTDATED`, so
 * nothing is ever accepted unseen. Versions it had already accepted add nothing.
 */
export function acceptancesOf(
  actor: Actor,
  read: readonly ReadVersion[],
  current: readonly LegalVersion[],
  accepted: AcceptedVersions,
  at: Instant,
): Acceptance[] {
  if (!mustAcceptTerms(actor)) {
    throw new ConflictError(
      'LEGAL_ACCEPTANCE_NOT_NEEDED',
      'The superadmin publishes the terms; it does not accept them',
    );
  }
  for (const version of read) {
    const inForce = current.find((candidate) => candidate.document === version.document);
    if (!inForce) {
      throw new NotFoundError(
        'LEGAL_VERSION_NOT_FOUND',
        `${version.document} has no version ${version.number}`,
      );
    }
    if (inForce.number !== version.number) {
      throw new ConflictError(
        'LEGAL_VERSION_OUTDATED',
        `${version.document} is at version ${inForce.number}, not ${version.number}`,
      );
    }
  }
  const pending = pendingVersions(actor, current, accepted);
  const unread = pending.filter((version) => !read.some((r) => r.document === version.document));
  if (unread.length > 0) {
    throw new ConflictError(
      'LEGAL_VERSION_OUTDATED',
      `Also pending: ${unread.map((version) => version.document).join(', ')}`,
    );
  }
  return pending.map((version) => ({
    userId: actor.userId,
    document: version.document,
    version: version.number,
    acceptedAt: at,
  }));
}
