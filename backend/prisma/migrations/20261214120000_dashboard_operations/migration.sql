-- Phase 41: what the superadmin's home says about operations.

-- The last run of each scheduled job, kept by JobRunner.
CREATE TABLE "job_run" (
    "name" TEXT NOT NULL,
    "last_run_at" TIMESTAMPTZ NOT NULL,
    "failed" BOOLEAN NOT NULL,
    "note" TEXT NOT NULL,
    "last_success_at" TIMESTAMPTZ,

    CONSTRAINT "job_run_pkey" PRIMARY KEY ("name")
);

-- Each backup that finished, written by infra/backup.sh with psql.
CREATE TABLE "backup_run" (
    "id" BIGSERIAL NOT NULL,
    "mode" TEXT NOT NULL,
    "finished_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "snapshot" TEXT,

    CONSTRAINT "backup_run_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "backup_run_mode" CHECK ("mode" IN ('nightly', 'local'))
);

CREATE INDEX "backup_run_finished_at_idx" ON "backup_run"("finished_at");
