import { Body, Controller, Get, Header, Param, Put, StreamableFile } from '@nestjs/common';
import {
  type DocumentKind,
  documentKindSchema,
  type DocumentVersion as VersionResponse,
  type DocumentVersionSummary,
  type GoverningDocument as DocumentResponse,
  type InitialVersionRequest,
  initialVersionRequestSchema,
} from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, LocalDate } from '../../../shared-kernel/index.js';
import {
  type DocumentView,
  ReadDocumentVersion,
  ReadGoverningDocument,
  RenderGoverningDocument,
  SetInitialVersion,
  type VersionEntry,
  type VersionView,
} from '../application/index.js';

const kindParam = new ZodValidationPipe(documentKindSchema);
const numberParam = new ZodValidationPipe(z.coerce.number().int().positive().max(100_000));

const FILE_NAMES: Record<DocumentKind, string> = {
  HOUSE_RULES: 'reglamento-interno',
  AGREEMENTS: 'ley-de-acuerdos',
};

const toSummary = ({ version, validUntil }: VersionEntry): DocumentVersionSummary => ({
  number: version.number,
  effectiveFrom: String(version.effectiveFrom),
  validUntil: validUntil && String(validUntil),
  reason: version.reason,
  origin: version.origin,
  recordedAt: String(version.recordedAt),
});

const toVersion = (view: VersionView): VersionResponse => ({
  ...toSummary(view),
  text: view.version.text,
  parameters: {
    cuota: view.parameters.cuota?.centavos ?? null,
    limpieza: view.parameters.limpieza?.centavos ?? null,
    basura: view.parameters.basura?.centavos ?? null,
    multa: view.parameters.multa?.centavos ?? null,
  },
});

const toDocument = (view: DocumentView): DocumentResponse => ({
  kind: view.kind,
  current: view.current && toVersion(view.current),
  versions: view.versions.map(toSummary),
  canSetInitial: view.canSetInitial,
});

/**
 * The building's documents (ADR-0037): everyone with a session reads them (question 31),
 * the superadmin transcribes the initial version, and only the one in force is printed.
 */
@Controller('documents/:kind')
export class DocumentsController {
  constructor(
    private readonly read: ReadGoverningDocument,
    private readonly readVersion: ReadDocumentVersion,
    private readonly setInitialVersion: SetInitialVersion,
    private readonly render: RenderGoverningDocument,
  ) {}

  @Get()
  async document(
    @CurrentActor() actor: Actor,
    @Param('kind', kindParam) kind: DocumentKind,
  ): Promise<DocumentResponse> {
    return toDocument(await this.read.execute(actor, kind));
  }

  @Get('versions/:number')
  async version(
    @Param('kind', kindParam) kind: DocumentKind,
    @Param('number', numberParam) number: number,
  ): Promise<VersionResponse> {
    return toVersion(await this.readVersion.execute(kind, number));
  }

  /** The transcription, or its correction while it is the only version. */
  @Put('initial')
  async setInitial(
    @CurrentActor() actor: Actor,
    @Param('kind', kindParam) kind: DocumentKind,
    @Body(new ZodValidationPipe(initialVersionRequestSchema)) body: InitialVersionRequest,
  ): Promise<DocumentResponse> {
    await this.setInitialVersion.execute(actor, kind, {
      text: body.text,
      effectiveFrom: LocalDate.parse(body.effectiveFrom),
      reason: body.reason,
    });
    return toDocument(await this.read.execute(actor, kind));
  }

  /** Only the version in force: a printed copy is never an outdated one. */
  @Get('document.pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async pdf(@Param('kind', kindParam) kind: DocumentKind): Promise<StreamableFile> {
    return new StreamableFile(await this.render.execute(kind), {
      disposition: `attachment; filename="${FILE_NAMES[kind]}.pdf"`,
    });
  }
}
