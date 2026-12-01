import {
  ConflictError,
  type Instant,
  type LocalDate,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/index.js';

/** The house rules (convivencia) and the agreements on how the building is run. */
export const DOCUMENT_KINDS = ['HOUSE_RULES', 'AGREEMENTS'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_TEXT_MAX_LENGTH = 50_000;
export const DOCUMENT_REASON_MAX_LENGTH = 300;

/** The parameters a text may quote, and the rate each one reads (the same as the shared contract). */
export const DOCUMENT_PARAMETERS = {
  cuota: 'maintenanceFee',
  limpieza: 'cleaningPerVisit',
  basura: 'garbageWeekly',
  multa: 'shiftSkipPenalty',
} as const;
export type DocumentParameter = keyof typeof DOCUMENT_PARAMETERS;

const PARAMETER = /\{\{\s*([^{}]*?)\s*\}\}/g;

/**
 * - `INITIAL`: transcribed from paper by the superadmin.
 * - `REFORM`: a reform the owners approved by vote (ADR-0038).
 */
export type VersionOrigin = 'INITIAL' | 'REFORM';

export interface VersionContent {
  readonly text: string;
  /** The day it took effect: for a transcription, the meeting that agreed it. */
  readonly effectiveFrom: LocalDate;
  /** Where it comes from, e.g. «Minuta de la reunión del 14 de enero de 2023». */
  readonly reason: string;
}

export interface DocumentVersion extends VersionContent {
  readonly kind: DocumentKind;
  readonly number: number;
  readonly origin: VersionOrigin;
  readonly recordedAt: Instant;
  readonly recordedBy: string;
  /** The reform it came from; null for the initial version. */
  readonly reformId: string | null;
}

/** What an approved reform brings to its document. */
export interface AdoptedReform {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly baseVersion: number;
  readonly title: string;
  readonly text: string;
  readonly proposedBy: string;
}

/** A document's text as it is kept: trimmed, with Unix line ends and its parameters checked. */
export function checkedText(raw: string): string {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  if (text === '' || text.length > DOCUMENT_TEXT_MAX_LENGTH) {
    throw new ValidationError(
      'DOCUMENT_TEXT_INVALID',
      `The text must have 1 to ${DOCUMENT_TEXT_MAX_LENGTH} characters`,
    );
  }
  const unknown = [...text.matchAll(PARAMETER)]
    .map((match) => match[1] ?? '')
    .filter((name) => !Object.hasOwn(DOCUMENT_PARAMETERS, name));
  if (unknown.length > 0) {
    throw new ValidationError(
      'DOCUMENT_PARAMETER_UNKNOWN',
      `Unknown parameters: ${[...new Set(unknown)].join(', ')}`,
    );
  }
  return text;
}

/** Where a version comes from, or why a reform is proposed: 1 to 300 characters. */
export function checkedReason(raw: string): string {
  const reason = raw.trim();
  if (reason === '' || reason.length > DOCUMENT_REASON_MAX_LENGTH) {
    throw new ValidationError(
      'DOCUMENT_REASON_INVALID',
      `The reason must have 1 to ${DOCUMENT_REASON_MAX_LENGTH} characters`,
    );
  }
  return reason;
}

/** The content as it is kept, in force no later than today. */
function checkedContent(content: VersionContent, today: LocalDate): VersionContent {
  const text = checkedText(content.text);
  const reason = checkedReason(content.reason);
  if (content.effectiveFrom.isAfter(today)) {
    throw new ValidationError(
      'DOCUMENT_DATE_IN_FUTURE',
      `A version in force from ${content.effectiveFrom} has not taken effect on ${today}`,
    );
  }
  return { text, effectiveFrom: content.effectiveFrom, reason };
}

/**
 * One of the building's written documents, as the series of its versions (ADR-0037). The
 * one in force is the latest. A version is never edited, with one exception: the initial
 * transcription may be corrected while it is the only version, since nothing was voted on
 * it yet.
 */
export class GoverningDocument {
  private constructor(
    readonly kind: DocumentKind,
    private readonly list: readonly DocumentVersion[],
  ) {}

  static of(kind: DocumentKind, versions: readonly DocumentVersion[]): GoverningDocument {
    return new GoverningDocument(
      kind,
      [...versions].sort((a, b) => a.number - b.number),
    );
  }

  /** Oldest first. */
  get versions(): readonly DocumentVersion[] {
    return this.list;
  }

  /** The version in force; null before the first is captured. */
  get current(): DocumentVersion | null {
    return this.list.at(-1) ?? null;
  }

  version(number: number): DocumentVersion {
    const found = this.list.find((version) => version.number === number);
    if (!found) {
      throw new NotFoundError(
        'DOCUMENT_VERSION_NOT_FOUND',
        `${this.kind} has no version ${number}`,
      );
    }
    return found;
  }

  /** Its last day in force: the day before the next one took effect; null for the current. */
  validUntil(version: DocumentVersion): LocalDate | null {
    const next = this.list.find((other) => other.number === version.number + 1);
    return next ? next.effectiveFrom.plusDays(-1) : null;
  }

  /** Whether the initial version may be captured or corrected: none yet, or only it. */
  get initialIsOpen(): boolean {
    return this.list.length <= 1;
  }

  /**
   * The superadmin's transcription: the first version, or a correction of it while it is the
   * only one. Returns the version as it stood before, if any, for the audit log.
   */
  setInitial(
    content: VersionContent,
    recordedBy: string,
    today: LocalDate,
    now: Instant,
  ): { readonly version: DocumentVersion; readonly before: DocumentVersion | null } {
    if (!this.initialIsOpen) {
      throw new ConflictError(
        'INITIAL_VERSION_LOCKED',
        `${this.kind} has later versions: its initial one is fixed`,
      );
    }
    const version: DocumentVersion = {
      kind: this.kind,
      number: 1,
      origin: 'INITIAL',
      ...checkedContent(content, today),
      recordedAt: now,
      recordedBy,
      reformId: null,
    };
    return { version, before: this.list[0] ?? null };
  }

  /**
   * An approved reform becomes the next version, in force from the day it was approved. It
   * must start from the version in force: another reform approved first makes it outdated.
   */
  adopt(reform: AdoptedReform, today: LocalDate, now: Instant): DocumentVersion {
    const current = this.current;
    if (!current || current.number !== reform.baseVersion) {
      throw new ConflictError(
        'REFORM_OUTDATED',
        `Reform ${reform.id} starts from version ${reform.baseVersion} of ${this.kind}, which is no longer in force`,
      );
    }
    return {
      kind: this.kind,
      number: current.number + 1,
      origin: 'REFORM',
      text: reform.text,
      effectiveFrom: today,
      reason: `Reforma «${reform.title}», aprobada por votación`,
      recordedAt: now,
      recordedBy: reform.proposedBy,
      reformId: reform.id,
    };
  }
}
