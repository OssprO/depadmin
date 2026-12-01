import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  creationOf,
  DomainError,
  type Instant,
  type LocalDate,
  type Money,
  NotFoundError,
  trackChanges,
  UNIT_OF_WORK,
  type UnitOfWork,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import { GetRates } from '../../settings/application/index.js';
import {
  DOCUMENT_PARAMETERS,
  DOCUMENT_REPOSITORY,
  type DocumentKind,
  type DocumentParameter,
  type DocumentRepository,
  type DocumentVersion,
  type GoverningDocument,
  type VersionContent,
} from '../domain/index.js';
import { DOCUMENT_AUDIT, DocumentAuditAction } from './document-audit.js';

/** What each parameter read on a day; all null before the rates were set. */
export type ParameterValues = Readonly<Record<DocumentParameter, Money | null>>;

/** A version and the days it was in force. */
export interface VersionEntry {
  readonly version: DocumentVersion;
  /** Its last day in force; null for the one in force. */
  readonly validUntil: LocalDate | null;
}

/** A version to read, with the amounts its parameters stood for. */
export interface VersionView extends VersionEntry {
  readonly parameters: ParameterValues;
}

export interface DocumentView {
  readonly kind: DocumentKind;
  readonly current: VersionView | null;
  /** Newest first. */
  readonly versions: readonly VersionEntry[];
  /** The superadmin, while there is no version or only the initial one. */
  readonly canSetInitial: boolean;
}

/** The version in force, as its PDF prints it. */
export interface PrintedDocument extends VersionView {
  readonly generatedAt: Instant;
}

/** Port: lays the version in force out as a PDF. The adapter (react-pdf) is in infrastructure. */
export interface DocumentRenderer {
  render(document: PrintedDocument): Promise<Uint8Array>;
}

export const DOCUMENT_RENDERER = Symbol('DocumentRenderer');

const policy = new WriteAccessPolicy();
const parameterNames = Object.keys(DOCUMENT_PARAMETERS) as DocumentParameter[];

/**
 * What a version's parameters read: the rates in force on its last day, or today for the one
 * in force, so each version reads with the amounts of its time.
 */
@Injectable()
export class DocumentParameters {
  constructor(
    private readonly rates: GetRates,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async of(document: GoverningDocument, version: DocumentVersion): Promise<VersionView> {
    const validUntil = document.validUntil(version);
    const day = validUntil ?? this.clock.today();
    let values: ParameterValues;
    try {
      const rates = await this.rates.forMonth(day.yearMonth);
      values = Object.fromEntries(
        parameterNames.map((name) => [name, rates[DOCUMENT_PARAMETERS[name]]]),
      ) as ParameterValues;
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      values = Object.fromEntries(parameterNames.map((name) => [name, null])) as ParameterValues;
    }
    return { version, validUntil, parameters: values };
  }
}

/** A document for everyone with a session (question 31): the version in force and the list. */
@Injectable()
export class ReadGoverningDocument {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly parameters: DocumentParameters,
  ) {}

  async execute(actor: Actor, kind: DocumentKind): Promise<DocumentView> {
    const document = await this.documents.load(kind);
    const { current } = document;
    return {
      kind,
      current: current && (await this.parameters.of(document, current)),
      versions: [...document.versions]
        .reverse()
        .map((version) => ({ version, validUntil: document.validUntil(version) })),
      canSetInitial: actor.role === 'SUPERADMIN' && document.initialIsOpen,
    };
  }
}

/** Any version, earlier ones included, to read or compare on screen. */
@Injectable()
export class ReadDocumentVersion {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly parameters: DocumentParameters,
  ) {}

  async execute(kind: DocumentKind, number: number): Promise<VersionView> {
    const document = await this.documents.load(kind);
    return this.parameters.of(document, document.version(number));
  }
}

/**
 * The superadmin transcribes a document from paper, or corrects the transcription while it
 * is the only version (ADR-0037). Transcribing is an auxiliary's task: it decides nothing.
 */
@Injectable()
export class SetInitialVersion {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    actor: Actor,
    kind: DocumentKind,
    content: VersionContent,
  ): Promise<DocumentVersion> {
    policy.assertCanAdminister(actor);
    return this.unitOfWork.run(async () => {
      // A reform approved meanwhile would add a version: one waits for the other.
      await this.documents.lock(kind);
      const document = await this.documents.load(kind);
      const { version, before } = document.setInitial(
        content,
        actor.userId,
        this.clock.today(),
        this.clock.now(),
      );
      await this.documents.saveInitial(version);
      await this.audit.record(
        actor,
        before
          ? trackChanges(DOCUMENT_AUDIT, before).change(DocumentAuditAction.CORRECTED, version)
          : creationOf(DOCUMENT_AUDIT, DocumentAuditAction.ADDED, version),
      );
      return version;
    });
  }
}

/**
 * The version in force as a PDF. Only that one is offered, so a printed copy is never an
 * outdated one; earlier versions are read on screen.
 */
@Injectable()
export class RenderGoverningDocument {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    @Inject(DOCUMENT_RENDERER) private readonly renderer: DocumentRenderer,
    private readonly parameters: DocumentParameters,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(kind: DocumentKind): Promise<Uint8Array> {
    const document = await this.documents.load(kind);
    const { current } = document;
    if (!current) throw new NotFoundError('DOCUMENT_NOT_FOUND', `${kind} has no version yet`);
    const view = await this.parameters.of(document, current);
    return this.renderer.render({ ...view, generatedAt: this.clock.now() });
  }
}
