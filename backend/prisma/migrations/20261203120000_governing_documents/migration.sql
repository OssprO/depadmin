-- The house rules and the agreements, as versions (phase 26, ADR-0037).

-- CreateEnum
CREATE TYPE "document_kind" AS ENUM ('HOUSE_RULES', 'AGREEMENTS');

-- CreateEnum
CREATE TYPE "document_version_origin" AS ENUM ('INITIAL');

-- CreateTable
CREATE TABLE "document_version" (
    "document" "document_kind" NOT NULL,
    "number" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "effective_from" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "origin" "document_version_origin" NOT NULL,
    "recorded_at" TIMESTAMPTZ NOT NULL,
    "recorded_by" UUID NOT NULL,

    CONSTRAINT "document_version_pkey" PRIMARY KEY ("document","number")
);

-- AddForeignKey
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: Prisma's diff ignores CHECKs.
ALTER TABLE "document_version"
  ADD CONSTRAINT "document_version_number" CHECK ("number" >= 1),
  -- Only the first version is a transcription; later ones are reforms (phase 27).
  ADD CONSTRAINT "document_version_initial" CHECK (("origin" = 'INITIAL') = ("number" = 1)),
  ADD CONSTRAINT "document_version_text" CHECK (char_length("text") BETWEEN 1 AND 50000 AND btrim("text") <> ''),
  ADD CONSTRAINT "document_version_reason" CHECK (char_length("reason") BETWEEN 1 AND 300 AND btrim("reason") <> '');
