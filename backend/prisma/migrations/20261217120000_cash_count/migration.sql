-- Phase 38: the last cash count each user kept, private to them.
CREATE TABLE "cash_count" (
    "user_id" UUID NOT NULL,
    "pieces" JSONB NOT NULL,
    "account" INTEGER NOT NULL,
    "cash_at_save" INTEGER,
    "saved_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "cash_count_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "cash_count_account_check" CHECK ("account" >= 0)
);

ALTER TABLE "cash_count" ADD CONSTRAINT "cash_count_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
