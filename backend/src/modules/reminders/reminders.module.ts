import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { ShiftsModule } from '../shifts/shifts.module.js';
import { SendReminders } from './application/index.js';
import { REMINDER_LOG } from './domain/index.js';
import { PrismaReminderLog } from './infrastructure/prisma-reminder-log.js';
import { SendRemindersJob } from './jobs/send-reminders.job.js';

/**
 * The daily reminders (ADR-0035), at the top of the graph: what each depto owes comes from
 * reports, who holds the shift from shifts, whom to write from identity; the state of each
 * month from the global `MONTH_LEDGER`, and the emails go through the global `OUTBOX`.
 */
@Module({
  imports: [IdentityModule, ReportsModule, ShiftsModule],
  providers: [
    { provide: REMINDER_LOG, useClass: PrismaReminderLog },
    SendReminders,
    SendRemindersJob,
  ],
})
export class RemindersModule {}
