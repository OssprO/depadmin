import { Inject, Injectable } from '@nestjs/common';
import { ValidationError, type YearMonth } from '../../../shared-kernel/index.js';
import {
  REPORT_RENDERER,
  RenderMonthlyReport,
  type ReportDocument,
  type ReportRenderer,
} from './report-document.js';

/** The most months one PDF holds: a whole administration, or a year. */
export const MAX_REPORT_RANGE_MONTHS = 12;

/**
 * The balance of several months in one PDF, as the building shared it on paper: each month's
 * report after the other, oldest first. Each reads as its own PDF does: a closed month frozen,
 * an open one as a draft, a month of the history sheet by sheet. Everyone can read it, like
 * the report of a month.
 */
@Injectable()
export class RenderReportRange {
  constructor(
    private readonly monthly: RenderMonthlyReport,
    @Inject(REPORT_RENDERER) private readonly renderer: ReportRenderer,
  ) {}

  async execute(from: YearMonth, to: YearMonth): Promise<Uint8Array> {
    if (from.isAfter(to) || from.monthsUntil(to) >= MAX_REPORT_RANGE_MONTHS) {
      throw new ValidationError(
        'REPORT_RANGE_INVALID',
        `A report covers 1 to ${MAX_REPORT_RANGE_MONTHS} months, from ${from} to ${to}`,
      );
    }
    // One month at a time: each reads several tables, and a range must not take every
    // connection of the pool at once. Every month is gathered before anything is laid out,
    // so a month not opened yet fails the whole range.
    const documents: ReportDocument[] = [];
    for (const month of from.through(to)) {
      documents.push(...(await this.monthly.documents(month)));
    }
    return this.renderer.render(documents);
  }
}
