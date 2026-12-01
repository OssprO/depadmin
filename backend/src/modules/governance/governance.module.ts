import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { UnitsModule } from '../units/units.module.js';
import {
  ApplyReform,
  CastVote,
  CloseReforms,
  CurrentParameters,
  DOCUMENT_RENDERER,
  DocumentParameters,
  EditReform,
  ListParameterReforms,
  ListReforms,
  PendingVotes,
  ProposeParameterChange,
  ProposeReform,
  PublishReform,
  ReadDocumentVersion,
  ReadGoverningDocument,
  ReadReform,
  ReformAccess,
  ReformDecision,
  ReformsToApply,
  RenderGoverningDocument,
  SetInitialVersion,
  UnapplyReform,
  UpdateReform,
  VOTING_RULES,
  VotingRulesFromSettings,
  WithdrawReform,
} from './application/index.js';
import { DOCUMENT_REPOSITORY, REFORM_REPOSITORY } from './domain/index.js';
import { DocumentsController } from './http/documents.controller.js';
import { ReformsController } from './http/reforms.controller.js';
import { ReactPdfDocumentRenderer } from './infrastructure/pdf/react-pdf-document-renderer.js';
import { PrismaDocumentRepository } from './infrastructure/prisma-document.repository.js';
import { PrismaReformRepository } from './infrastructure/prisma-reform.repository.js';
import { CloseReformsJob } from './jobs/close-reforms.job.js';

/**
 * The house rules and the agreements (ADR-0037), and their reforms by vote (ADR-0038), also of
 * the building's parameters, which settings records. The amounts come from settings' rates, the deptos that vote from units, the emails' recipients
 * from identity, and who holds the shift from the global `SHIFT_ROSTER`.
 */
@Module({
  imports: [SettingsModule, UnitsModule, IdentityModule],
  controllers: [DocumentsController, ReformsController],
  providers: [
    { provide: DOCUMENT_REPOSITORY, useClass: PrismaDocumentRepository },
    { provide: DOCUMENT_RENDERER, useClass: ReactPdfDocumentRenderer },
    { provide: REFORM_REPOSITORY, useClass: PrismaReformRepository },
    { provide: VOTING_RULES, useClass: VotingRulesFromSettings },
    CurrentParameters,
    DocumentParameters,
    ReadGoverningDocument,
    ReadDocumentVersion,
    SetInitialVersion,
    RenderGoverningDocument,
    ReformAccess,
    ReformDecision,
    ListReforms,
    ReadReform,
    ProposeReform,
    EditReform,
    PublishReform,
    CastVote,
    WithdrawReform,
    UpdateReform,
    PendingVotes,
    CloseReforms,
    CloseReformsJob,
    ProposeParameterChange,
    ListParameterReforms,
    ReformsToApply,
    ApplyReform,
    UnapplyReform,
  ],
})
export class GovernanceModule {}
