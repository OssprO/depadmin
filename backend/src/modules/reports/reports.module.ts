import { Global, Module } from '@nestjs/common';
import { MONTH_LEDGER } from '../../shared-kernel/index.js';
import { BillingModule } from '../billing/billing.module.js';
import { CashbookModule } from '../cashbook/cashbook.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ShiftsModule } from '../shifts/shifts.module.js';
import { UnitsModule } from '../units/units.module.js';
import {
  CloseMonth,
  ExportMovements,
  GetAccounts,
  GetActivityCalendar,
  GetMonthHistory,
  GetMonthlyReport,
  GetOpeningBalances,
  GetReportingStart,
  MonthOpening,
  OpenCurrentMonth,
  OpenMonth,
  RenderAccountDocuments,
  RenderMonthlyReport,
  RenderReportRange,
  RenderShiftSchedule,
  GetYearlySummary,
  IssueReceipt,
  PDF_SIGNER,
  RenderYearlySummary,
  ReopenMonth,
  REPORT_RENDERER,
  ReportMonthLedger,
  SetOpeningBalance,
  SetReportingStart,
  StartBooksWithHistory,
  VerifyReceipt,
} from './application/index.js';
import { RECEIPT_ISSUE_REPOSITORY, REPORT_REPOSITORY } from './domain/index.js';
import { AccountDocumentsController } from './http/account-documents.controller.js';
import { ReceiptVerificationController } from './http/receipt-verification.controller.js';
import { ReportsController } from './http/reports.controller.js';
import { ReactPdfReportRenderer } from './infrastructure/pdf/react-pdf-report-renderer.js';
import { PrismaReceiptIssueRepository } from './infrastructure/prisma-receipt-issue.repository.js';
import { PrismaReportRepository } from './infrastructure/prisma-report.repository.js';
import { PadesPdfSigner } from './infrastructure/signing/pades-pdf-signer.js';
import { OpenCurrentMonthJob } from './jobs/open-current-month.job.js';

/**
 * Global for one thing only: the `MONTH_LEDGER` port, which the cashbook and units modules
 * ask without importing this module (it reads them, so importing it back would be a cycle).
 * It asks the `PAPER_RECORD` port the same way, which the history module provides.
 */
@Global()
@Module({
  imports: [CashbookModule, BillingModule, ShiftsModule, SettingsModule, UnitsModule],
  controllers: [ReportsController, AccountDocumentsController, ReceiptVerificationController],
  providers: [
    { provide: REPORT_REPOSITORY, useClass: PrismaReportRepository },
    { provide: REPORT_RENDERER, useClass: ReactPdfReportRenderer },
    { provide: RECEIPT_ISSUE_REPOSITORY, useClass: PrismaReceiptIssueRepository },
    { provide: PDF_SIGNER, useClass: PadesPdfSigner },
    ReportMonthLedger,
    { provide: MONTH_LEDGER, useExisting: ReportMonthLedger },
    SetReportingStart,
    StartBooksWithHistory,
    GetReportingStart,
    MonthOpening,
    OpenMonth,
    OpenCurrentMonth,
    CloseMonth,
    ReopenMonth,
    GetMonthlyReport,
    GetMonthHistory,
    RenderMonthlyReport,
    RenderReportRange,
    GetYearlySummary,
    RenderYearlySummary,
    GetActivityCalendar,
    RenderShiftSchedule,
    GetAccounts,
    GetOpeningBalances,
    SetOpeningBalance,
    RenderAccountDocuments,
    IssueReceipt,
    VerifyReceipt,
    ExportMovements,
    OpenCurrentMonthJob,
  ],
  exports: [
    MONTH_LEDGER,
    GetReportingStart,
    StartBooksWithHistory,
    GetMonthHistory,
    GetAccounts,
    GetYearlySummary,
    GetActivityCalendar,
  ],
})
export class ReportsModule {}
