import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BUILDING_TIME_ZONE } from '../../../platform/clock/system-clock.js';
import { JobRunner } from '../../../platform/jobs/job-runner.js';
import { describePurge, PurgeFiles } from '../application/index.js';

/** Every night at 4:15, after the backup of 3:30 (ADR-0036). */
@Injectable()
export class PurgeFilesJob {
  private readonly logger = new Logger(PurgeFilesJob.name);

  constructor(
    private readonly purge: PurgeFiles,
    private readonly jobs: JobRunner,
  ) {}

  @Cron('15 4 * * *', { name: 'purge-files', timeZone: BUILDING_TIME_ZONE })
  run(): Promise<void> {
    return this.jobs.run('purge-files', this.logger, 'Could not purge the files', async () =>
      describePurge(await this.purge.execute()),
    );
  }
}
