import { Module } from '@nestjs/common';
import { ReportsModule } from '../reports/reports.module.js';
import { ClearCashCount, GetCashCount, SaveCashCount } from './application/index.js';
import { CASH_COUNT_REPOSITORY } from './domain/index.js';
import { CashCountController } from './http/cash-count.controller.js';
import { PrismaCashCountRepository } from './infrastructure/prisma-cash-count.repository.js';

/** The tools that keep something (phase 38): the cash counter's state. Reads the cash from reports. */
@Module({
  imports: [ReportsModule],
  controllers: [CashCountController],
  providers: [
    { provide: CASH_COUNT_REPOSITORY, useClass: PrismaCashCountRepository },
    GetCashCount,
    SaveCashCount,
    ClearCashCount,
  ],
})
export class ToolsModule {}
