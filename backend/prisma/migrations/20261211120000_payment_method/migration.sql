-- Phase 31: how a depto paid. An optional column; earlier rows stay null, «sin indicar».
-- Only adds (ADR-0029).
CREATE TYPE "payment_method" AS ENUM ('CASH', 'TRANSFER', 'DEPOSIT');

ALTER TABLE "cash_movement" ADD COLUMN "payment_method" "payment_method";

-- Hand-written, which Prisma's diff ignores: only a depto payment says how it was paid.
ALTER TABLE "cash_movement"
  ADD CONSTRAINT "cash_movement_payment_method_only_payments"
  CHECK ("payment_method" IS NULL OR "category" = 'UNIT_PAYMENT');
