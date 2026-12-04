import { Injectable } from '@nestjs/common';
import { PrismaDatabase } from '../prisma/prisma-database.js';

/** How long a run's note may be: enough for an error's first lines. */
const MAX_NOTE_LENGTH = 500;

/** One run of a scheduled job, as `JobRunner` saw it. */
export interface JobRunRecord {
  readonly name: string;
  readonly at: Date;
  readonly failed: boolean;
  readonly note: string;
}

/**
 * The last run of each scheduled job (`job_run`, phase 41), which the superadmin's home
 * shows beside the backups. One row per job, overwritten by each run.
 */
@Injectable()
export class JobRunLog {
  constructor(private readonly database: PrismaDatabase) {}

  async record({ name, at, failed, note }: JobRunRecord): Promise<void> {
    const run = { lastRunAt: at, failed, note: note.slice(0, MAX_NOTE_LENGTH) };
    const success = failed ? {} : { lastSuccessAt: at };
    await this.database.client.jobRun.upsert({
      where: { name },
      create: { name, ...run, ...success },
      update: { ...run, ...success },
    });
  }
}
