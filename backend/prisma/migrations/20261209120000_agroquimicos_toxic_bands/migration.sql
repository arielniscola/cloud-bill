-- Módulo "agroquimicos": banda toxicológica SENASA por producto y, por empresa,
-- qué bandas exigen lote + vencimiento. Todo nullable: sin el módulo no cambia nada.

-- Código de banda: IA | IB | II | III | IV (ver shared/constants/toxicBands.ts).
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "toxicBand" TEXT;

-- CSV de códigos que exigen lote + vencimiento. NULL = todas (valor por defecto).
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "agroLotBands" TEXT;

CREATE INDEX IF NOT EXISTS "products_companyId_toxicBand_idx"
  ON "products" ("companyId", "toxicBand") WHERE "toxicBand" IS NOT NULL;
