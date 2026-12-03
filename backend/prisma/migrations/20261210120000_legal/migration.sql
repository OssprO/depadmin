-- Phase 42 (ADR-0042): the terms of use and the privacy notice, and who accepted which
-- version. Only adds (ADR-0029).
CREATE TYPE "legal_document" AS ENUM ('TERMS_OF_USE', 'PRIVACY_NOTICE');

CREATE TABLE "legal_document_version" (
    "document" "legal_document" NOT NULL,
    "number" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ NOT NULL,
    "published_by" UUID NOT NULL,

    CONSTRAINT "legal_document_version_pkey" PRIMARY KEY ("document","number")
);

CREATE TABLE "legal_acceptance" (
    "user_id" UUID NOT NULL,
    "document" "legal_document" NOT NULL,
    "version" INTEGER NOT NULL,
    "accepted_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "legal_acceptance_pkey" PRIMARY KEY ("user_id","document","version")
);

CREATE INDEX "legal_acceptance_document_version_idx" ON "legal_acceptance"("document", "version");

ALTER TABLE "legal_document_version" ADD CONSTRAINT "legal_document_version_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "legal_acceptance" ADD CONSTRAINT "legal_acceptance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "legal_acceptance" ADD CONSTRAINT "legal_acceptance_document_version_fkey" FOREIGN KEY ("document", "version") REFERENCES "legal_document_version"("document", "number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written, which Prisma's diff ignores.
ALTER TABLE "legal_document_version"
  ADD CONSTRAINT "legal_document_version_number_positive" CHECK ("number" >= 1),
  ADD CONSTRAINT "legal_document_version_text_length" CHECK (char_length("text") BETWEEN 1 AND 50000),
  ADD CONSTRAINT "legal_document_version_summary_length" CHECK (char_length("summary") BETWEEN 1 AND 300);

-- A published version and an acceptance are records of what was said and agreed to: never
-- changed or removed, like the audit log. (TRUNCATE stays, for the tests' reset.)
CREATE FUNCTION "legal_reject_change"() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (% rejected)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "legal_document_version_no_update_delete"
  BEFORE UPDATE OR DELETE ON "legal_document_version"
  FOR EACH ROW EXECUTE FUNCTION "legal_reject_change"();

CREATE TRIGGER "legal_acceptance_no_update_delete"
  BEFORE UPDATE OR DELETE ON "legal_acceptance"
  FOR EACH ROW EXECUTE FUNCTION "legal_reject_change"();
