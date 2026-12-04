-- Transferencias de una Orden de Pago: se elige la cuenta bancaria propia que
-- se debita al pagar la OP.
ALTER TABLE "orden_pago_payments" ADD COLUMN IF NOT EXISTS "bankAccountId" TEXT REFERENCES "bank_accounts"("id");

-- Una OP con varias transferencias genera un movimiento bancario por línea
-- (posiblemente en cuentas distintas): ordenPagoId deja de ser único.
ALTER TABLE "bank_movements" DROP CONSTRAINT IF EXISTS "bank_movements_ordenPagoId_key";
DROP INDEX IF EXISTS "bank_movements_ordenPagoId_key";
CREATE INDEX IF NOT EXISTS "idx_bank_movements_orden_pago" ON "bank_movements"("ordenPagoId");
