-- Trazabilidad del egreso de cheques en cartera: a quién se entregó / endosó.
ALTER TABLE "cheque_egresos" ADD COLUMN IF NOT EXISTS "recipientName"       TEXT;
ALTER TABLE "cheque_egresos" ADD COLUMN IF NOT EXISTS "recipientSupplierId" TEXT REFERENCES "suppliers"("id");
