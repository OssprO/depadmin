import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import {
  DOCUMENT_RENDERER,
  DocumentParameters,
  ReadDocumentVersion,
  ReadGoverningDocument,
  RenderGoverningDocument,
  SetInitialVersion,
} from './application/index.js';
import { DOCUMENT_REPOSITORY } from './domain/index.js';
import { DocumentsController } from './http/documents.controller.js';
import { ReactPdfDocumentRenderer } from './infrastructure/pdf/react-pdf-document-renderer.js';
import { PrismaDocumentRepository } from './infrastructure/prisma-document.repository.js';

/** The house rules and the agreements (ADR-0037); their amounts come from settings' rates. */
@Module({
  imports: [SettingsModule],
  controllers: [DocumentsController],
  providers: [
    { provide: DOCUMENT_REPOSITORY, useClass: PrismaDocumentRepository },
    { provide: DOCUMENT_RENDERER, useClass: ReactPdfDocumentRenderer },
    DocumentParameters,
    ReadGoverningDocument,
    ReadDocumentVersion,
    SetInitialVersion,
    RenderGoverningDocument,
  ],
})
export class GovernanceModule {}
