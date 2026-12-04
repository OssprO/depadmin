-- Phase 35 (ADR-0045): temporary delegations of the administration, by days. Only adds
-- (ADR-0029).
-- CreateEnum
CREATE TYPE "temporary_delegation_status" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED', 'ENDED');

-- CreateEnum
CREATE TYPE "delegation_ender" AS ENUM ('DATE', 'ADMINISTRATOR', 'DELEGATE', 'SUPERADMIN');

-- CreateTable
CREATE TABLE "temporary_delegation" (
    "id" UUID NOT NULL,
    "period_start" DATE NOT NULL,
    "administrator_unit" INTEGER NOT NULL,
    "delegate_unit" INTEGER NOT NULL,
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "last_day" DATE NOT NULL,
    "status" "temporary_delegation_status" NOT NULL,
    "responded_at" TIMESTAMPTZ,
    "accepted_on" DATE,
    "ended_at" TIMESTAMPTZ,
    "ended_by" "delegation_ender",

    CONSTRAINT "temporary_delegation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "temporary_delegation_period_start_idx" ON "temporary_delegation"("period_start");

-- CreateIndex
CREATE INDEX "temporary_delegation_status_starts_on_idx" ON "temporary_delegation"("status", "starts_on");

-- AddForeignKey
ALTER TABLE "temporary_delegation" ADD CONSTRAINT "temporary_delegation_administrator_unit_fkey" FOREIGN KEY ("administrator_unit") REFERENCES "unit"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temporary_delegation" ADD CONSTRAINT "temporary_delegation_delegate_unit_fkey" FOREIGN KEY ("delegate_unit") REFERENCES "unit"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temporary_delegation" ADD CONSTRAINT "temporary_delegation_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One open delegation (pending or accepted) per shift period, also between two requests at
-- once. Expired and finished ones are stored so before a new one is saved.
CREATE UNIQUE INDEX "temporary_delegation_one_open_per_period"
  ON "temporary_delegation" ("period_start")
  WHERE "status" IN ('PENDING', 'ACCEPTED');

ALTER TABLE "temporary_delegation"
  ADD CONSTRAINT "temporary_delegation_other_depto"
    CHECK ("administrator_unit" <> "delegate_unit"),
  ADD CONSTRAINT "temporary_delegation_days"
    CHECK ("starts_on" <= COALESCE("ends_on", "last_day") AND COALESCE("ends_on", "last_day") <= "last_day"),
  ADD CONSTRAINT "temporary_delegation_accepted"
    CHECK (("status" IN ('ACCEPTED', 'ENDED')) = ("accepted_on" IS NOT NULL)),
  ADD CONSTRAINT "temporary_delegation_ended"
    CHECK (("status" = 'ENDED') = ("ended_by" IS NOT NULL));
