-- Kalender-Token nicht mehr im Klartext: verschlüsselt (zum Anzeigen) plus SHA-256 (für die Suche).
-- Bestehende Tokens stellt das Backend nach dem Rollout um (services/calendarFeed.ts), der Schlüssel
-- ist der Datenbank nicht bekannt. "calendar_token" bleibt bis dahin als Altbestand.
ALTER TABLE "users" ADD COLUMN "calendar_token_hash" TEXT;
ALTER TABLE "users" ADD COLUMN "calendar_token_enc" TEXT;

CREATE UNIQUE INDEX "users_calendar_token_hash_key" ON "users"("calendar_token_hash");
