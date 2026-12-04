import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AppearanceModule } from './modules/appearance/appearance.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { CashbookModule } from './modules/cashbook/cashbook.module.js';
import { ContactsModule } from './modules/contacts/contacts.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { FilesModule } from './modules/files/files.module.js';
import { GovernanceModule } from './modules/governance/governance.module.js';
import { HistoryModule } from './modules/history/history.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { LegalModule } from './modules/legal/legal.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { NoticesModule } from './modules/notices/notices.module.js';
import { RemindersModule } from './modules/reminders/reminders.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { ShiftsModule } from './modules/shifts/shifts.module.js';
import { ToolsModule } from './modules/tools/tools.module.js';
import { UnitsModule } from './modules/units/units.module.js';
import { ClientErrorsModule } from './platform/client-errors/client-errors.module.js';
import { ClockModule } from './platform/clock/clock.module.js';
import { ConfigModule } from './platform/config/config.module.js';
import { HealthModule } from './platform/health/health.module.js';
import { ThrottlingModule } from './platform/http/throttling.module.js';
import { JobsModule } from './platform/jobs/jobs.module.js';
import { LoggerModule } from './platform/logger/logger.module.js';
import { PrismaModule } from './platform/prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    ClockModule,
    PrismaModule,
    // Runs the modules' @Cron jobs (each in its module's jobs/ folder).
    ScheduleModule.forRoot(),
    JobsModule,
    ThrottlingModule,
    HealthModule,
    ClientErrorsModule,
    AppearanceModule,
    AuditModule,
    MailModule,
    FilesModule,
    IdentityModule,
    LegalModule,
    UnitsModule,
    ShiftsModule,
    SettingsModule,
    CashbookModule,
    BillingModule,
    ReportsModule,
    HistoryModule,
    NoticesModule,
    ContactsModule,
    RemindersModule,
    GovernanceModule,
    DashboardModule,
    ToolsModule,
  ],
})
export class AppModule {}
