-- Phase 32 (ADR-0044): the receipts the shift administrator issues, each with the
-- fingerprint of what it said. Only adds (ADR-0029).
-- CreateTable
CREATE TABLE "receipt_issue" (
    "id" UUID NOT NULL,
    "movement_id" UUID NOT NULL,
    "folio" INTEGER NOT NULL,
    "fingerprint" CHAR(43) NOT NULL,
    "issued_at" TIMESTAMPTZ NOT NULL,
    "issued_by" UUID NOT NULL,
    "issued_by_unit" INTEGER NOT NULL,

    CONSTRAINT "receipt_issue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "receipt_issue_folio_idx" ON "receipt_issue"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "receipt_issue_movement_id_fingerprint_key" ON "receipt_issue"("movement_id", "fingerprint");

-- AddForeignKey
ALTER TABLE "receipt_issue" ADD CONSTRAINT "receipt_issue_movement_id_fkey" FOREIGN KEY ("movement_id") REFERENCES "cash_movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_issue" ADD CONSTRAINT "receipt_issue_issued_by_fkey" FOREIGN KEY ("issued_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The folio is the payment's own: a copy, so verification finds it without the row.
CREATE FUNCTION "receipt_issue_check_folio"() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "cash_movement"
    WHERE "id" = NEW."movement_id" AND "receipt_number" = NEW."folio"
  ) THEN
    RAISE EXCEPTION 'receipt_issue: folio % is not movement %''s', NEW."folio", NEW."movement_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'receipt_issue_folio_matches';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "receipt_issue_folio_matches"
  BEFORE INSERT ON "receipt_issue"
  FOR EACH ROW EXECUTE FUNCTION "receipt_issue_check_folio"();

-- Append-only, like the audit log: an issue is never changed or taken back.
CREATE FUNCTION "receipt_issue_reject_change"() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (% rejected)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "receipt_issue_no_update_delete"
  BEFORE UPDATE OR DELETE ON "receipt_issue"
  FOR EACH ROW EXECUTE FUNCTION "receipt_issue_reject_change"();
