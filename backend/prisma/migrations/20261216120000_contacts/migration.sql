-- Phase 34: the agenda. A depto's contacts and the services the building hires.
CREATE TABLE "unit_contact" (
    "id" UUID NOT NULL,
    "unit_number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unit_contact_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unit_contact_phone_check" CHECK ("phone" ~ '^[0-9]{10}$')
);

CREATE TABLE "building_service" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact_name" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "building_service_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "building_service_phone_check" CHECK ("phone" ~ '^[0-9]{10}$')
);

CREATE INDEX "unit_contact_unit_number_idx" ON "unit_contact"("unit_number");

ALTER TABLE "unit_contact" ADD CONSTRAINT "unit_contact_unit_number_fkey" FOREIGN KEY ("unit_number") REFERENCES "unit"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The services the building hires today, for the shift administrator to fill in.
INSERT INTO "building_service" ("id", "name") VALUES
    (gen_random_uuid(), 'Limpieza'),
    (gen_random_uuid(), 'Recolección de basura'),
    (gen_random_uuid(), 'Cámaras de seguridad'),
    (gen_random_uuid(), 'Pintura'),
    (gen_random_uuid(), 'Mantenimiento de portones');
