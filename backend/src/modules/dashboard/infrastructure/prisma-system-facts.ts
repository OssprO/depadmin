import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../platform/config/env.js';
import { fromDbInstant } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type { BackupFacts, JobRunFact, SystemFacts } from '../application/index.js';

/**
 * The version from the environment (set by the Deploy workflow), and the runs of the jobs
 * and the backups from the tables `JobRunner` and `infra/backup.sh` write.
 */
@Injectable()
export class PrismaSystemFacts implements SystemFacts {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly database: PrismaDatabase,
  ) {}

  version(): string {
    return this.config.get('APP_VERSION', { infer: true });
  }

  async jobRuns(): Promise<JobRunFact[]> {
    const rows = await this.database.db.jobRun.findMany({ orderBy: { name: 'asc' } });
    return rows.map((row) => ({
      name: row.name,
      lastRunAt: fromDbInstant(row.lastRunAt),
      failed: row.failed,
      lastSuccessAt: row.lastSuccessAt && fromDbInstant(row.lastSuccessAt),
    }));
  }

  async backups(): Promise<BackupFacts> {
    const last = async (mode: 'nightly' | 'local') => {
      const row = await this.database.db.backupRun.findFirst({
        where: { mode },
        orderBy: { finishedAt: 'desc' },
        select: { finishedAt: true },
      });
      return row && fromDbInstant(row.finishedAt);
    };
    const [lastNightly, lastLocal] = await Promise.all([last('nightly'), last('local')]);
    return { lastNightly, lastLocal };
  }
}
