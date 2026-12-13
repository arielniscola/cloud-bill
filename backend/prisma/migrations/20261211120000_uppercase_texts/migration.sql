-- "Textos en mayúscula" por empresa: con la opción activa, nombres y datos
-- descriptivos (producto, rubro, categoría, marca, depósito, domicilios, etc.)
-- se guardan en mayúscula. Ver src/infrastructure/services/uppercaseTexts.ts.
ALTER TABLE "app_settings" ADD COLUMN IF NOT EXISTS "uppercaseTexts" BOOLEAN NOT NULL DEFAULT false;
