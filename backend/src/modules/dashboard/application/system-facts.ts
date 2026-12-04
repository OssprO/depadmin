import type { Instant } from '../../../shared-kernel/index.js';

/** The last run of a scheduled job, as `JobRunner` kept it (`job_run`). */
export interface JobRunFact {
  readonly name: string;
  readonly lastRunAt: Instant;
  readonly failed: boolean;
  readonly lastSuccessAt: Instant | null;
}

/** The newest backup of each kind that `infra/backup.sh` wrote down (`backup_run`). */
export interface BackupFacts {
  /** The nightly one, which also copied it to B2. */
  readonly lastNightly: Instant | null;
  /** The one deploy.sh takes before the migrations, only on the VPS. */
  readonly lastLocal: Instant | null;
}

/**
 * What the platform knows about itself (phase 41), outside any module's tables: the version
 * it runs, its jobs' runs and the backups.
 */
export interface SystemFacts {
  version(): string;
  jobRuns(): Promise<JobRunFact[]>;
  backups(): Promise<BackupFacts>;
}

export const SYSTEM_FACTS = Symbol('SystemFacts');

/**
 * The scheduled jobs (each module's `jobs/` folder, by the name `JobRunner` reports), and
 * how long after its last run one is late: a run missed and some slack.
 */
export const SCHEDULED_JOBS: readonly { readonly name: string; readonly lateAfterHours: number }[] =
  [
    { name: 'open-current-month', lateAfterHours: 26 },
    { name: 'close-reforms', lateAfterHours: 26 },
    { name: 'purge-expired-sessions', lateAfterHours: 26 },
    { name: 'purge-files', lateAfterHours: 26 },
    { name: 'send-reminders', lateAfterHours: 26 },
    // Every ten minutes.
    { name: 'deliver-emails', lateAfterHours: 0.5 },
  ];
