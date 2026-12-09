import { Prisma, PrismaClient } from '@prisma/client';
import prisma from '../database/prisma';
import { columnExists } from '../database/columnExists';
import { reconcileLots } from '../database/repositories/stockLots';
import { modulesInclude, parseEnabledModules } from '../../shared/constants/modules';
import {
  ToxicBandCode,
  isToxicBandCode,
  parseAgroLotBands,
  toxicBandLabel,
} from '../../shared/constants/toxicBands';
import { AppError } from '../../shared/errors/AppError';

// Módulo "agroquimicos": cada producto lleva una banda toxicológica SENASA y la
// empresa decide qué bandas exigen lote + vencimiento. Un producto de esas
// bandas es "estricto": su stock no puede entrar al lote S/L.
//
// Todo se apaga solo si la empresa no tiene el módulo (o si la migración
// 20261209120000 todavía no se aplicó): las demás empresas no pagan nada.

type Client = Prisma.TransactionClient | PrismaClient;

async function agroColumnsExist(): Promise<boolean> {
  return (await columnExists('products', 'toxicBand')) && (await columnExists('companies', 'agroLotBands'));
}

/**
 * Si el producto es estricto, devuelve su banda; si no, null.
 * Una sola query: banda del producto + módulos y configuración de la empresa.
 */
export async function strictLotBand(client: Client, productId: string): Promise<ToxicBandCode | null> {
  if (!(await agroColumnsExist())) return null;
  const rows = await client.$queryRaw<{ toxicBand: string | null; enabledModules: string | null; agroLotBands: string | null }[]>`
    SELECT p."toxicBand", c."enabledModules", c."agroLotBands"
    FROM "products" p
    JOIN "companies" c ON c.id = p."companyId"
    WHERE p.id = ${productId}
    LIMIT 1
  `;
  const r = rows[0];
  if (!r || !isToxicBandCode(r.toxicBand)) return null;
  if (!modulesInclude(parseEnabledModules(r.enabledModules), 'agroquimicos')) return null;
  return parseAgroLotBands(r.agroLotBands).includes(r.toxicBand) ? r.toxicBand : null;
}

export function strictLotMessage(productName: string, band: ToxicBandCode): string {
  return `"${productName}" es ${toxicBandLabel(band)}: el ingreso exige lote y vencimiento`;
}

export async function getAgroLotBands(companyId: string): Promise<ToxicBandCode[]> {
  if (!(await agroColumnsExist())) return parseAgroLotBands(null);
  const rows = await prisma.$queryRaw<{ agroLotBands: string | null }[]>`
    SELECT "agroLotBands" FROM "companies" WHERE id = ${companyId} LIMIT 1
  `;
  return parseAgroLotBands(rows[0]?.agroLotBands);
}

/**
 * Guarda qué bandas exigen lote y activa `trackLots` en los productos de esas
 * bandas que todavía no lo tenían (su stock actual queda en el lote S/L).
 */
export async function setAgroLotBands(companyId: string, bands: ToxicBandCode[]): Promise<{ productsUpdated: number }> {
  if (!(await agroColumnsExist())) {
    throw new AppError('Falta aplicar la migración 20261209120000_agroquimicos_toxic_bands', 500);
  }
  const csv = [...new Set(bands)].join(',');
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`UPDATE "companies" SET "agroLotBands" = ${csv} WHERE id = ${companyId}`;
    if (bands.length === 0) return { productsUpdated: 0 };
    const updated = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "products" SET "trackLots" = true, "trackStock" = true, "updatedAt" = NOW()
      WHERE "companyId" = ${companyId}
        AND "toxicBand" IN (${Prisma.join(bands)})
        AND ("trackLots" = false OR "trackStock" = false)
      RETURNING id
    `;
    for (const p of updated) await reconcileLots(tx, p.id);
    return { productsUpdated: updated.length };
  }, { timeout: 60_000 });
}

/**
 * Asigna (o quita, con null) la banda de un producto. Si queda estricto, se
 * fuerzan stock y lotes. Devuelve true si el producto quedó estricto.
 */
export async function applyProductToxicBand(productId: string, band: ToxicBandCode | null): Promise<boolean> {
  if (!(await agroColumnsExist())) return false;
  await prisma.$executeRaw`UPDATE "products" SET "toxicBand" = ${band} WHERE id = ${productId}`;
  if (!band || !(await strictLotBand(prisma, productId))) return false;

  const prev = await prisma.$queryRaw<{ trackLots: boolean; trackStock: boolean }[]>`
    SELECT "trackLots", "trackStock" FROM "products" WHERE id = ${productId}
  `;
  if (!prev[0]?.trackLots || !prev[0]?.trackStock) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE "products" SET "trackLots" = true, "trackStock" = true, "updatedAt" = NOW() WHERE id = ${productId}`;
      await reconcileLots(tx, productId);
    });
  }
  return true;
}

/** Banda por producto, para enriquecer listados (vacío si no hay columna). */
export async function toxicBandsOf(productIds: string[]): Promise<Map<string, ToxicBandCode>> {
  const map = new Map<string, ToxicBandCode>();
  if (productIds.length === 0 || !(await columnExists('products', 'toxicBand'))) return map;
  const rows = await prisma.$queryRaw<{ id: string; toxicBand: string | null }[]>`
    SELECT id, "toxicBand" FROM "products"
    WHERE id IN (${Prisma.join(productIds)}) AND "toxicBand" IS NOT NULL
  `;
  for (const r of rows) if (isToxicBandCode(r.toxicBand)) map.set(r.id, r.toxicBand);
  return map;
}

/**
 * La compra directa (sin remito) no lleva lote: para un producto estricto se
 * rechaza antes de crear nada y se pide ingresarlo con remito de compra.
 */
export async function assertNoStrictProducts(productIds: string[]): Promise<void> {
  for (const id of new Set(productIds)) {
    const band = await strictLotBand(prisma, id);
    if (band) {
      const p = await prisma.$queryRaw<{ name: string }[]>`SELECT name FROM "products" WHERE id = ${id}`;
      throw new AppError(
        `${strictLotMessage(p[0]?.name ?? 'El producto', band)}. Ingresá la mercadería con un remito de compra.`,
        400,
      );
    }
  }
}
