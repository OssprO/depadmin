-- Phase 30b (ADR-0041): palettes of accents by date. Only adds a table (ADR-0029).
CREATE TABLE "palette_schedule" (
    "id" UUID NOT NULL,
    "palette" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "palette_schedule_pkey" PRIMARY KEY ("id")
);

-- Hand-written, which Prisma's diff ignores.
ALTER TABLE "palette_schedule"
  ADD CONSTRAINT "palette_schedule_in_order" CHECK ("starts_on" <= "ends_on"),
  -- One palette a day: two schedules never share a day.
  ADD CONSTRAINT "palette_schedule_no_overlap" EXCLUDE USING gist (
    daterange("starts_on", "ends_on", '[]') WITH &&
  );
