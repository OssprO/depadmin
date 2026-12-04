import { Module } from '@nestjs/common';
import { CashbookModule } from '../cashbook/cashbook.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ShiftsModule } from '../shifts/shifts.module.js';
import { GetDashboard, SYSTEM_FACTS } from './application/index.js';
import { DashboardController } from './http/dashboard.controller.js';
import { PrismaSystemFacts } from './infrastructure/prisma-system-facts.js';

/**
 * The home's widgets (phase 41), at the top of the graph like the reminders: it only reads,
 * from reports (the summary, the accounts, the activity calendar), cashbook, settings,
 * shifts and identity, and the email queue from the global mail module.
 */
@Module({
  imports: [ReportsModule, CashbookModule, SettingsModule, ShiftsModule, IdentityModule],
  controllers: [DashboardController],
  providers: [{ provide: SYSTEM_FACTS, useClass: PrismaSystemFacts }, GetDashboard],
})
export class DashboardModule {}
