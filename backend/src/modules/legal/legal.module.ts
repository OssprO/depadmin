import { Global, Module } from '@nestjs/common';
import { TERMS_GATE } from '../../shared-kernel/index.js';
import { IdentityModule } from '../identity/identity.module.js';
import {
  AcceptTerms,
  GetLegalDocument,
  GetLegalVersion,
  GetTermsStatus,
  LegalTermsGate,
  ListLegalAcceptances,
  PublishLegalVersion,
} from './application/index.js';
import { LEGAL_REPOSITORY } from './domain/index.js';
import { LegalController } from './http/legal.controller.js';
import { PrismaLegalRepository } from './infrastructure/prisma-legal.repository.js';

/**
 * The terms of use and the privacy notice (phase 42, ADR-0042). It reads identity's users for
 * the superadmin's list of acceptances. Global for one thing only: the `TERMS_GATE` port,
 * which identity asks on every request without importing this module.
 */
@Global()
@Module({
  imports: [IdentityModule],
  controllers: [LegalController],
  providers: [
    { provide: LEGAL_REPOSITORY, useClass: PrismaLegalRepository },
    { provide: TERMS_GATE, useClass: LegalTermsGate },
    GetLegalDocument,
    GetLegalVersion,
    PublishLegalVersion,
    GetTermsStatus,
    AcceptTerms,
    ListLegalAcceptances,
  ],
  exports: [TERMS_GATE],
})
export class LegalModule {}
