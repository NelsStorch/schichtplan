-- Überlebensweisheiten der 404-Seite (Admin-Portal), leere Verbandsliste = alle Verbände
CREATE TABLE "survival_tips" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "organizations" "OrganizationType"[] DEFAULT ARRAY[]::"OrganizationType"[],
    "locale" "Locale",
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "survival_tips_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "survival_tips_is_active_idx" ON "survival_tips"("is_active");
