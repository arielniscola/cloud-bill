import { Request } from 'express';
import prisma from '../database/prisma';
import { columnExists } from '../database/columnExists';

/**
 * "Textos en mayúscula" (config por empresa, `app_settings.uppercaseTexts`).
 *
 * Con la opción activa, los nombres y datos descriptivos se guardan en
 * mayúscula: producto, variante, rubro, categoría, marca, depósito, domicilio
 * de clientes/proveedores, comprador CF, descripción de líneas, cajas, cuentas
 * bancarias, tarjetas, motivos de caja, bancos, provincias y localidades.
 * Observaciones, notas y detalles quedan como se escribieron.
 *
 * El nombre de clientes y proveedores va SIEMPRE en mayúscula (lo hacen sus
 * DTOs y la importación), con o sin esta opción.
 *
 * Tres vías:
 *  1. `applyUppercaseToBody()`: en authMiddleware, antes de la validación, para
 *     las altas/ediciones JSON que figuran en BODY_RULES.
 *  2. `uppercaseExistingTexts()`: pasa a mayúscula lo ya cargado. Corre al
 *     activar la opción y al terminar cada importación (CSV/Excel).
 *  3. El front muestra esos inputs en mayúscula mientras se escribe.
 */

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { value: boolean; expiresAt: number }>();

export function invalidateUppercaseTexts(companyId: string): void {
  cache.delete(companyId);
}

export async function isUppercaseTextsEnabled(companyId: string | undefined): Promise<boolean> {
  if (!companyId) return false;
  const cached = cache.get(companyId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let value = false;
  if (await columnExists('app_settings', 'uppercaseTexts')) {
    const rows = await prisma.$queryRaw<{ uppercaseTexts: boolean }[]>`
      SELECT "uppercaseTexts" FROM "app_settings" WHERE id = ${companyId} LIMIT 1
    `;
    value = Boolean(rows[0]?.uppercaseTexts);
  }
  cache.set(companyId, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

/** `items[].description` = cada elemento del array `items`. */
const BODY_RULES: { path: RegExp; fields: string[] }[] = [
  { path: /^\/api\/customers(\/[^/]+)?$/,                      fields: ['address', 'city', 'province'] },
  { path: /^\/api\/suppliers(\/[^/]+)?$/,                      fields: ['address', 'city'] },
  { path: /^\/api\/products(\/[^/]+)?$/,                       fields: ['name'] },
  { path: /^\/api\/products\/[^/]+\/variants(\/[^/]+)?$/,      fields: ['name'] },
  { path: /^\/api\/product-variants(\/[^/]+)?$/,               fields: ['name'] },
  { path: /^\/api\/(rubros|categories|brands)(\/[^/]+)?$/,     fields: ['name'] },
  { path: /^\/api\/warehouses(\/[^/]+)?$/,                     fields: ['name', 'address'] },
  { path: /^\/api\/budgets(\/[^/]+)?$/,                        fields: ['items[].description'] },
  { path: /^\/api\/orden-pedidos(\/[^/]+)?$/,                  fields: ['buyerName', 'items[].description'] },
  { path: /^\/api\/invoices(\/[^/]+)?$/,                       fields: ['buyerName'] },
  { path: /^\/api\/purchases(\/[^/]+)?$/,                      fields: ['items[].description'] },
  { path: /^\/api\/cash-registers(\/[^/]+)?$/,                 fields: ['name'] },
  { path: /^\/api\/(banks|cards)(\/[^/]+)?$/,                  fields: ['name', 'bank'] },
  { path: /^\/api\/cash-movement-reasons(\/[^/]+)?$/,          fields: ['name'] },
  { path: /^\/api\/(bancos|provincias|localidades)(\/[^/]+)?$/, fields: ['name'] },
];

function upperField(obj: unknown, field: string): void {
  if (!obj || typeof obj !== 'object') return;
  const rec = obj as Record<string, unknown>;
  const arrayMatch = /^(\w+)\[\]\.(.+)$/.exec(field);
  if (arrayMatch) {
    const list = rec[arrayMatch[1]];
    if (Array.isArray(list)) list.forEach((item) => upperField(item, arrayMatch[2]));
    return;
  }
  const value = rec[field];
  if (typeof value === 'string') rec[field] = value.toUpperCase();
}

/** Pasa a mayúscula los campos del body según la ruta. Llamar con req.companyId ya resuelto. */
export async function applyUppercaseToBody(req: Request): Promise<void> {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return;
  if (!req.body || typeof req.body !== 'object') return;
  const path = req.originalUrl.split('?')[0].replace(/\/+$/, '');
  const rules = BODY_RULES.filter((r) => r.path.test(path));
  if (rules.length === 0) return;
  if (!(await isUppercaseTextsEnabled(req.companyId))) return;
  for (const rule of rules) for (const field of rule.fields) upperField(req.body, field);
}

/** Tablas con companyId propio: columnas a convertir. */
const COMPANY_TABLES: { table: string; columns: string[] }[] = [
  { table: 'customers',             columns: ['name', 'address', 'city', 'province'] },
  { table: 'suppliers',             columns: ['name', 'address', 'city'] },
  { table: 'products',              columns: ['name'] },
  { table: 'product_variants',      columns: ['name'] },
  { table: 'rubros',                columns: ['name'] },
  { table: 'categories',            columns: ['name'] },
  { table: 'brands',                columns: ['name'] },
  { table: 'warehouses',            columns: ['name', 'address'] },
  { table: 'invoices',              columns: ['buyerName'] },
  { table: 'orden_pedidos',         columns: ['buyerName'] },
  { table: 'cash_registers',        columns: ['name'] },
  { table: 'bank_accounts',         columns: ['name', 'bank'] },
  { table: 'cards',                 columns: ['name', 'bank'] },
  { table: 'cash_movement_reasons', columns: ['name'] },
  { table: 'bancos',                columns: ['name'] },
  { table: 'provincias',            columns: ['name'] },
  { table: 'localidades',           columns: ['name'] },
];

/** Líneas sin companyId: se filtran por el comprobante padre. */
const ITEM_TABLES: { table: string; parent: string; fk: string }[] = [
  { table: 'budget_items',       parent: 'budgets',       fk: 'budgetId' },
  { table: 'orden_pedido_items', parent: 'orden_pedidos', fk: 'ordenPedidoId' },
  { table: 'purchase_items',     parent: 'purchases',     fk: 'purchaseId' },
];

/**
 * Pasa a mayúscula los textos ya guardados de la empresa. Idempotente: solo
 * toca filas que todavía tienen minúsculas. Los nombres de tablas/columnas son
 * constantes de este archivo, nunca vienen del request.
 */
export async function uppercaseExistingTexts(companyId: string): Promise<number> {
  let updated = 0;
  for (const { table, columns } of COMPANY_TABLES) {
    const present: string[] = [];
    for (const col of columns) if (await columnExists(table, col)) present.push(col);
    if (present.length === 0) continue;
    const set = present.map((c) => `"${c}" = UPPER("${c}")`).join(', ');
    const where = present.map((c) => `"${c}" <> UPPER("${c}")`).join(' OR ');
    updated += await prisma.$executeRawUnsafe(
      `UPDATE "${table}" SET ${set} WHERE "companyId" = $1 AND (${where})`,
      companyId,
    );
  }
  for (const { table, parent, fk } of ITEM_TABLES) {
    if (!(await columnExists(table, 'description'))) continue;
    updated += await prisma.$executeRawUnsafe(
      `UPDATE "${table}" i SET "description" = UPPER(i."description")
       FROM "${parent}" p
       WHERE p.id = i."${fk}" AND p."companyId" = $1 AND i."description" <> UPPER(i."description")`,
      companyId,
    );
  }
  return updated;
}

/** Al final de una importación: si la opción está activa, normaliza lo importado. */
export async function uppercaseAfterImport(companyId: string | undefined): Promise<void> {
  if (companyId && (await isUppercaseTextsEnabled(companyId))) {
    await uppercaseExistingTexts(companyId);
  }
}
