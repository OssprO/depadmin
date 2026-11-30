-- Reminders by email (phase 25b, ADR-0035). Only adds: the previous version still runs on it.

-- AlterEnum
ALTER TYPE "email_topic" ADD VALUE 'PAYMENT_REMINDERS';
ALTER TYPE "email_topic" ADD VALUE 'SHIFT_REMINDERS';

-- CreateEnum
CREATE TYPE "reminder_kind" AS ENUM ('PAYMENT', 'SHIFT_STARTS', 'HANDOVER', 'HANDOVER_UNCOVERED', 'CLOSE_MONTHS', 'CLOSE_LAST_DAY', 'MONTH_LEFT_OPEN');

-- CreateTable
CREATE TABLE "reminder_sent" (
    "kind" "reminder_kind" NOT NULL,
    "month" DATE NOT NULL,
    "recipient" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "reminder_sent_pkey" PRIMARY KEY ("kind","month","recipient")
);

-- A month is stored as its first day; whom, as a depto's number or "superadmin".
ALTER TABLE "reminder_sent" ADD CONSTRAINT "reminder_sent_month"
    CHECK (EXTRACT(DAY FROM "month") = 1);
ALTER TABLE "reminder_sent" ADD CONSTRAINT "reminder_sent_recipient"
    CHECK ("recipient" ~ '^([1-9][0-9]{2}|superadmin)$');
