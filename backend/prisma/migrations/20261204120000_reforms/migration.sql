-- Reforms of the house rules and the agreements, voted by the owners (phase 27, ADR-0038).

-- AlterEnum
ALTER TYPE "email_topic" ADD VALUE 'VOTES';

-- AlterEnum
ALTER TYPE "document_version_origin" ADD VALUE 'REFORM';

-- CreateEnum
CREATE TYPE "reform_status" AS ENUM ('DRAFT', 'VOTING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'OUTDATED');

-- AlterTable
ALTER TABLE "document_version" ADD COLUMN     "reform_id" UUID;

-- CreateTable
CREATE TABLE "reform" (
    "id" UUID NOT NULL,
    "document" "document_kind" NOT NULL,
    "base_version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "reform_status" NOT NULL,
    "proposed_by" UUID NOT NULL,
    "proposer_unit" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "published_at" TIMESTAMPTZ,
    "closes_on" DATE,
    "majority" INTEGER,
    "decided_at" TIMESTAMPTZ,

    CONSTRAINT "reform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reform_vote" (
    "reform_id" UUID NOT NULL,
    "unit" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "in_favor" BOOLEAN NOT NULL,
    "voted_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "reform_vote_pkey" PRIMARY KEY ("reform_id","unit")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_version_reform_id_key" ON "document_version"("reform_id");

-- CreateIndex
CREATE INDEX "reform_document_status_idx" ON "reform"("document", "status");

-- AddForeignKey
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_reform_id_fkey" FOREIGN KEY ("reform_id") REFERENCES "reform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reform" ADD CONSTRAINT "reform_proposed_by_fkey" FOREIGN KEY ("proposed_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reform_vote" ADD CONSTRAINT "reform_vote_reform_id_fkey" FOREIGN KEY ("reform_id") REFERENCES "reform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reform_vote" ADD CONSTRAINT "reform_vote_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: Prisma's diff ignores CHECKs. A value added to an enum above cannot be used
-- in this same transaction, so the version's check names only INITIAL.
ALTER TABLE "document_version"
  -- The initial version is the transcription; every other comes from a reform.
  ADD CONSTRAINT "document_version_reform" CHECK (("origin" = 'INITIAL') = ("reform_id" IS NULL));

ALTER TABLE "reform"
  ADD CONSTRAINT "reform_title" CHECK (char_length("title") BETWEEN 1 AND 100 AND btrim("title") <> ''),
  ADD CONSTRAINT "reform_reason" CHECK (char_length("reason") BETWEEN 1 AND 300 AND btrim("reason") <> ''),
  ADD CONSTRAINT "reform_text" CHECK (char_length("text") BETWEEN 1 AND 50000 AND btrim("text") <> ''),
  ADD CONSTRAINT "reform_base_version" CHECK ("base_version" >= 1),
  ADD CONSTRAINT "reform_proposer_unit" CHECK ("proposer_unit" IN (101, 102, 201, 202, 301, 302, 401, 402, 501, 502)),
  ADD CONSTRAINT "reform_majority" CHECK ("majority" BETWEEN 1 AND 10),
  -- A draft was never published, or went back to draft on an update.
  ADD CONSTRAINT "reform_draft" CHECK ("status" <> 'DRAFT' OR ("published_at" IS NULL AND "closes_on" IS NULL AND "majority" IS NULL)),
  -- Voting, or decided by vote: published, with its last day and its majority.
  ADD CONSTRAINT "reform_published" CHECK ("status" NOT IN ('VOTING', 'APPROVED', 'REJECTED') OR ("published_at" IS NOT NULL AND "closes_on" IS NOT NULL AND "majority" IS NOT NULL)),
  ADD CONSTRAINT "reform_decided" CHECK (("status" IN ('APPROVED', 'REJECTED', 'WITHDRAWN')) = ("decided_at" IS NOT NULL));

ALTER TABLE "reform_vote"
  ADD CONSTRAINT "reform_vote_unit" CHECK ("unit" IN (101, 102, 201, 202, 301, 302, 401, 402, 501, 502));
