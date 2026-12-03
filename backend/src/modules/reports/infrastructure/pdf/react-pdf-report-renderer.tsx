import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderToBuffer } from '@react-pdf/renderer';
import type { Env } from '../../../../platform/config/env.js';
import {
  type ReceiptDocument,
  type ReportDocument,
  type ReportRenderer,
  type StatementDocument,
  verificationPath,
  type YearlySummary,
} from '../../application/index.js';
import type { ShiftSchedule } from '../../../shifts/application/index.js';
import { ReceiptPdf, StatementPdf } from './account-pdf.js';
import { MonthlyReportPdf } from './monthly-report-pdf.js';
import { ShiftSchedulePdf } from './shift-schedule-pdf.js';
import { SummaryPdf } from './summary-pdf.js';

/**
 * Lays the report out with @react-pdf/renderer, in the API process: no headless browser,
 * so the server stays small (ADR-0007). It uses the standard PDF fonts, which every reader
 * has, so nothing is embedded. The receipts and statements share the report's style.
 */
@Injectable()
export class ReactPdfReportRenderer implements ReportRenderer {
  /** The app's public address, where a receipt's QR code leads. */
  private readonly appUrl: string;

  constructor(config: ConfigService<Env, true>) {
    this.appUrl = config.get('APP_URL', { infer: true });
  }

  async render(documents: readonly ReportDocument[]): Promise<Uint8Array> {
    return new Uint8Array(await renderToBuffer(<MonthlyReportPdf reports={documents} />));
  }

  async renderReceipt(document: ReceiptDocument): Promise<Uint8Array> {
    const url =
      document.issue && this.appUrl + verificationPath(document.folio, document.issue.fingerprint);
    return new Uint8Array(
      await renderToBuffer(<ReceiptPdf receipt={document} verificationUrl={url} />),
    );
  }

  async renderStatement(document: StatementDocument): Promise<Uint8Array> {
    return new Uint8Array(await renderToBuffer(<StatementPdf statement={document} />));
  }

  async renderSummary(summary: YearlySummary): Promise<Uint8Array> {
    return new Uint8Array(await renderToBuffer(<SummaryPdf summary={summary} />));
  }

  async renderShiftSchedule(schedule: ShiftSchedule): Promise<Uint8Array> {
    return new Uint8Array(await renderToBuffer(<ShiftSchedulePdf schedule={schedule} />));
  }
}
