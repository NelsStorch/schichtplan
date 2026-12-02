-- Zustand, den mehrere Backend-Instanzen teilen müssen (vorher im Arbeitsspeicher pro Prozess)

-- Versuchsbremsen (services/rateLimit.ts)
CREATE TABLE "rate_limit_hits" (
    "id" BIGSERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "hit_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_limit_hits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "rate_limit_hits_key_hit_at_idx" ON "rate_limit_hits"("key", "hit_at");
CREATE INDEX "rate_limit_hits_hit_at_idx" ON "rate_limit_hits"("hit_at");

-- Hintergrund-Jobs: ein Lauf pro Intervall im ganzen Cluster (services/jobLock.ts)
CREATE TABLE "job_runs" (
    "name" TEXT NOT NULL,
    "last_started_at" TIMESTAMP(3),
    "last_finished_at" TIMESTAMP(3),
    "locked_until" TIMESTAMP(3),

    CONSTRAINT "job_runs_pkey" PRIMARY KEY ("name")
);

-- Offene Cevi.DB-Kontoverknüpfungen (services/authSession.ts)
CREATE TABLE "pending_account_links" (
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_account_links_pkey" PRIMARY KEY ("token_hash")
);
CREATE INDEX "pending_account_links_expires_at_idx" ON "pending_account_links"("expires_at");
CREATE INDEX "pending_account_links_user_id_idx" ON "pending_account_links"("user_id");
ALTER TABLE "pending_account_links" ADD CONSTRAINT "pending_account_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
