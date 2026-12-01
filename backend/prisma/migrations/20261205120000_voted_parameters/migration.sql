-- Rates and the rules of the votes changed by vote (phase 27b, ADR-0038).

-- CreateEnum
CREATE TYPE "reform_target" AS ENUM ('DOCUMENT', 'PARAMETER');

-- AlterTable
ALTER TABLE "rate_change" ADD COLUMN     "reform_id" UUID;

-- AlterTable
ALTER TABLE "reform" ADD COLUMN     "applied_at" TIMESTAMPTZ,
ADD COLUMN     "applied_from" DATE,
ADD COLUMN     "applies_from" DATE,
ADD COLUMN     "decided_on" DATE,
ADD COLUMN     "parameter" TEXT,
ADD COLUMN     "target" "reform_target" NOT NULL DEFAULT 'DOCUMENT',
ADD COLUMN     "value" INTEGER,
ALTER COLUMN "document" DROP NOT NULL,
ALTER COLUMN "base_version" DROP NOT NULL,
ALTER COLUMN "text" DROP NOT NULL;

-- CreateTable
CREATE TABLE "voting_rule_change" (
    "rule" TEXT NOT NULL,
    "effective_from" DATE NOT NULL,
    "value" INTEGER NOT NULL,
    "agreed_on" DATE NOT NULL,
    "agreement" TEXT NOT NULL,
    "reform_id" UUID NOT NULL,

    CONSTRAINT "voting_rule_change_pkey" PRIMARY KEY ("rule","effective_from")
);

-- Hand-written: Prisma's diff ignores CHECKs.
ALTER TABLE "reform"
  ADD CONSTRAINT "reform_decided_on" CHECK (("decided_at" IS NULL) = ("decided_on" IS NULL)),
  -- A document's reform has its document, its version and its text, and nothing of a parameter.
  ADD CONSTRAINT "reform_target_document" CHECK ("target" <> 'DOCUMENT' OR (
    "document" IS NOT NULL AND "base_version" IS NOT NULL AND "text" IS NOT NULL
    AND "parameter" IS NULL AND "value" IS NULL AND "applies_from" IS NULL)),
  -- A parameter's reform has its parameter, its value and its first month, and nothing of a text.
  ADD CONSTRAINT "reform_target_parameter" CHECK ("target" <> 'PARAMETER' OR (
    "parameter" IS NOT NULL AND "value" IS NOT NULL AND "applies_from" IS NOT NULL
    AND "document" IS NULL AND "base_version" IS NULL AND "text" IS NULL)),
  ADD CONSTRAINT "reform_parameter" CHECK ("parameter" IN ('maintenanceFee', 'cleaningPerVisit', 'garbageWeekly', 'shiftSkipPenalty', 'votingMajority', 'votingDays')),
  ADD CONSTRAINT "reform_applies_from" CHECK ("applies_from" = date_trunc('month', "applies_from")),
  -- Applied: an approved parameter change, from its month or a later one.
  ADD CONSTRAINT "reform_applied" CHECK (("applied_at" IS NULL) = ("applied_from" IS NULL)
    AND ("applied_at" IS NULL OR ("status" = 'APPROVED' AND "target" = 'PARAMETER'
      AND "applied_from" = date_trunc('month', "applied_from") AND "applied_from" >= "applies_from")));

ALTER TABLE "voting_rule_change"
  ADD CONSTRAINT "voting_rule_change_rule" CHECK ("rule" IN ('votingMajority', 'votingDays')),
  ADD CONSTRAINT "voting_rule_change_month" CHECK ("effective_from" = date_trunc('month', "effective_from")),
  ADD CONSTRAINT "voting_rule_change_value" CHECK (
    ("rule" = 'votingMajority' AND "value" BETWEEN 1 AND 10)
    OR ("rule" = 'votingDays' AND "value" BETWEEN 1 AND 60)),
  ADD CONSTRAINT "voting_rule_change_agreement" CHECK (char_length("agreement") BETWEEN 1 AND 300);
