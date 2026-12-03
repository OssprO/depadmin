import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  type AcceptTermsRequest,
  acceptTermsRequestSchema,
  type LegalAcceptancesResponse,
  type LegalDocumentResponse,
  legalDocumentSchema,
  type LegalVersion as VersionResponse,
  type LegalVersionSummary,
  type PublishLegalVersionRequest,
  publishLegalVersionRequestSchema,
  type TermsStatus,
} from '@depadmin/shared';
import { z } from 'zod';
import { BeforeTerms, CurrentActor, Public } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import type { Actor } from '../../../shared-kernel/index.js';
import {
  type Acceptance,
  AcceptTerms,
  GetLegalDocument,
  GetLegalVersion,
  GetTermsStatus,
  type LegalDocument,
  type LegalVersion,
  ListLegalAcceptances,
  PublishLegalVersion,
} from '../application/index.js';

const documentParam = new ZodValidationPipe(legalDocumentSchema);
const numberParam = new ZodValidationPipe(z.coerce.number().int().positive().max(100_000));

const toSummary = (version: LegalVersion): LegalVersionSummary => ({
  document: version.document,
  number: version.number,
  summary: version.summary,
  publishedAt: String(version.publishedAt),
});

const toVersion = (version: LegalVersion): VersionResponse => ({
  ...toSummary(version),
  text: version.text,
});

const toAcceptance = (acceptance: Acceptance | undefined) =>
  acceptance ? { number: acceptance.version, acceptedAt: String(acceptance.acceptedAt) } : null;

/** The terms of use and the privacy notice (phase 42, ADR-0042). */
@Controller('legal')
export class LegalController {
  constructor(
    private readonly document: GetLegalDocument,
    private readonly version: GetLegalVersion,
    private readonly publish: PublishLegalVersion,
    private readonly status: GetTermsStatus,
    private readonly accept: AcceptTerms,
    private readonly acceptances: ListLegalAcceptances,
  ) {}

  /** Public, like the guide: the login and «Acerca de» link to them. */
  @Public()
  @Get('documents/:document')
  async read(
    @Param('document', documentParam) document: LegalDocument,
  ): Promise<LegalDocumentResponse> {
    const view = await this.document.execute(document);
    return {
      document: view.document,
      current: view.current && toVersion(view.current),
      versions: view.versions.map(toSummary),
    };
  }

  @Public()
  @Get('documents/:document/versions/:number')
  async readVersion(
    @Param('document', documentParam) document: LegalDocument,
    @Param('number', numberParam) number: number,
  ): Promise<VersionResponse> {
    return toVersion(await this.version.execute(document, number));
  }

  @Post('documents/:document/versions')
  async publishVersion(
    @CurrentActor() actor: Actor,
    @Param('document', documentParam) document: LegalDocument,
    @Body(new ZodValidationPipe(publishLegalVersionRequestSchema)) body: PublishLegalVersionRequest,
  ): Promise<VersionResponse> {
    return toVersion(await this.publish.execute(actor, document, body));
  }

  /** What the caller has yet to accept, before it may use anything else. */
  @BeforeTerms()
  @Get('acceptance')
  async pending(@CurrentActor() actor: Actor): Promise<TermsStatus> {
    const pending = await this.status.execute(actor);
    return {
      pending: pending.map(({ current, accepted }) => ({
        current: toVersion(current),
        accepted: accepted && toVersion(accepted),
      })),
    };
  }

  /** «Acepto». */
  @BeforeTerms()
  @Post('acceptance')
  @HttpCode(204)
  async acceptVersions(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(acceptTermsRequestSchema)) body: AcceptTermsRequest,
  ): Promise<void> {
    await this.accept.execute(actor, body.versions);
  }

  @Get('acceptances')
  async list(@CurrentActor() actor: Actor): Promise<LegalAcceptancesResponse> {
    const { current, accounts } = await this.acceptances.execute(actor);
    const numberOf = (document: LegalDocument) =>
      current.find((version) => version.document === document)?.number ?? null;
    return {
      current: {
        TERMS_OF_USE: numberOf('TERMS_OF_USE'),
        PRIVACY_NOTICE: numberOf('PRIVACY_NOTICE'),
      },
      accounts: accounts.map(({ user, accepted }) => ({
        userId: user.id,
        username: user.username,
        role: user.role,
        unit: user.unit?.value ?? null,
        disabled: user.disabled,
        accepted: {
          TERMS_OF_USE: toAcceptance(accepted.get('TERMS_OF_USE')),
          PRIVACY_NOTICE: toAcceptance(accepted.get('PRIVACY_NOTICE')),
        },
      })),
    };
  }
}
