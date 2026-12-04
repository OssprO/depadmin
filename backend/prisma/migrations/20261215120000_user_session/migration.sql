-- Phase 33: each session's start and device, beside its refresh tokens.
CREATE TABLE "user_session" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "browser" TEXT,
    "system" TEXT,

    CONSTRAINT "user_session_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_session_user_id_idx" ON "user_session"("user_id");

ALTER TABLE "user_session" ADD CONSTRAINT "user_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The sessions open before this release: their start is their oldest token still kept (the
-- purge may have taken earlier ones), and their device is unknown.
INSERT INTO "user_session" ("id", "user_id", "started_at")
SELECT "session_id", MIN("user_id"::text)::uuid, MIN("created_at")
FROM "refresh_token"
GROUP BY "session_id";
