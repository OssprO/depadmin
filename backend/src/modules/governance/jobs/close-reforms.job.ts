import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BUILDING_TIME_ZONE } from '../../../platform/clock/system-clock.js';
import { JobRunner } from '../../../platform/jobs/job-runner.js';
import { CloseReforms } from '../application/index.js';

/**
 * Just after midnight in the building: a vote whose last day was yesterday is decided as it
 * stands (ADR-0038). Daily, so a day the server was down is caught up the next one.
 */
@Injectable()
export class CloseReformsJob {
  private readonly logger = new Logger(CloseReformsJob.name);

  constructor(
    private readonly close: CloseReforms,
    private readonly jobs: JobRunner,
  ) {}

  @Cron('20 0 * * *', { name: 'close-reforms', timeZone: BUILDING_TIME_ZONE })
  run(): Promise<void> {
    return this.jobs.run('close-reforms', this.logger, 'Could not close the reforms', async () => {
      const closed = await this.close.execute();
      return closed === 0 ? null : `Closed ${closed} reform(s)`;
    });
  }
}
