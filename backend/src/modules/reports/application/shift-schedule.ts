import { Inject, Injectable } from '@nestjs/common';
import type { YearMonth } from '../../../shared-kernel/index.js';
import { GetShiftSchedule } from '../../shifts/application/index.js';
import { REPORT_RENDERER, type ReportRenderer } from './report-document.js';

/**
 * The shift schedule of a range as a PDF, to share (phase 29): each period with who
 * administers it, its delegations and skip penalties, and the day its months must be
 * closed by. Everyone may download it.
 */
@Injectable()
export class RenderShiftSchedule {
  constructor(
    private readonly schedule: GetShiftSchedule,
    @Inject(REPORT_RENDERER) private readonly renderer: ReportRenderer,
  ) {}

  async execute(from: YearMonth, to: YearMonth): Promise<Uint8Array> {
    return this.renderer.renderShiftSchedule(await this.schedule.execute(from, to));
  }
}
