-- Precio unitario con 6 decimales en facturas y órdenes de pedido. Cuando el
-- usuario carga el precio FINAL (con IVA), el neto unitario casi nunca es
-- redondo (1.000 / 1,21 = 826,446281…). Con 2 decimales se truncaba al
-- guardar y, al reabrir el comprobante, el total recalculado se corría unos
-- centavos del precio final cargado. Solo amplía la precisión: los valores
-- existentes no cambian.
ALTER TABLE "invoice_items"      ALTER COLUMN "unitPrice" TYPE DECIMAL(16,6);
ALTER TABLE "orden_pedido_items" ALTER COLUMN "unitPrice" TYPE DECIMAL(16,6);
