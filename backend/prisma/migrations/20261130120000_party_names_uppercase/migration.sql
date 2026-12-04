-- Nombres de clientes y proveedores siempre en mayúscula.
-- El backend normaliza los altas/ediciones; esto pasa a mayúscula lo ya cargado
-- (incluye el cliente genérico "Consumidor Final" → "CONSUMIDOR FINAL").
UPDATE customers SET name = UPPER(name) WHERE name <> UPPER(name);
UPDATE suppliers SET name = UPPER(name) WHERE name <> UPPER(name);
