-- Files and the book's attachments (phase 16a, ADR-0036). Only adds.

-- CreateTable
CREATE TABLE "stored_file" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "stored_at" TIMESTAMPTZ NOT NULL,
    "removed_at" TIMESTAMPTZ,
    "purged_at" TIMESTAMPTZ,

    CONSTRAINT "stored_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movement_attachment" (
    "file_id" UUID NOT NULL,
    "movement_id" UUID NOT NULL,

    CONSTRAINT "movement_attachment_pkey" PRIMARY KEY ("file_id")
);

-- CreateIndex
CREATE INDEX "stored_file_removed_at_idx" ON "stored_file"("removed_at");

-- CreateIndex
CREATE INDEX "movement_attachment_movement_id_idx" ON "movement_attachment"("movement_id");

-- AddForeignKey
ALTER TABLE "movement_attachment" ADD CONSTRAINT "movement_attachment_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_file"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_attachment" ADD CONSTRAINT "movement_attachment_movement_id_fkey" FOREIGN KEY ("movement_id") REFERENCES "cash_movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- What a kept file can be: the types accepted, up to 10 MB, a SHA-256 in hex, a name with
-- its extension; purged only once removed.
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_media_type"
    CHECK ("media_type" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'));
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_size"
    CHECK ("size" BETWEEN 1 AND 10485760);
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_sha256"
    CHECK ("sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_name"
    CHECK (char_length("name") BETWEEN 5 AND 110);
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_purged"
    CHECK ("purged_at" IS NULL OR "removed_at" IS NOT NULL);
