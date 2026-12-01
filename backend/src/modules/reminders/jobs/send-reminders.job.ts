import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BUILDING_TIME_ZONE } from '../../../platform/clock/system-clock.js';
import { JobRunner } from '../../../platform/jobs/job-runner.js';
import { describeRun, SendReminders } from '../application/index.js';

/**
 * Every morning at 9 in the building (ADR-0035): not at midnight, when the month opens and
 * nobody wants an email. It runs daily, so a day the server was down is caught up the next
 * one while each reminder is still of use.
 */
@Injectable()
export class SendRemindersJob {
  private readonly logger = new Logger(SendRemindersJob.name);

  constructor(
    private readonly send: SendReminders,
    private readonly jobs: JobRunner,
  ) {}

  @Cron('0 9 * * *', { name: 'send-reminders', timeZone: BUILDING_TIME_ZONE })
  run(): Promise<void> {
    return this.jobs.run('send-reminders', this.logger, 'Could not send the reminders', async () =>
      describeRun(await this.send.execute()),
    );
  }
}
