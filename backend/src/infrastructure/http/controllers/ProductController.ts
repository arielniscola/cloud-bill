import { Request, Response, NextFunction } from 'express';
import { container } from 'tsyringe';
import { IProductRepository } from '../../../domain/repositories/IProductRepository';
import { IActivityLogRepository } from '../../../domain/repositories/IActivityLogRepository';
import { NotFoundError, ConflictError } from '../../../shared/errors/AppError';
import { Decimal } from '@prisma/client/runtime/library';
import {
  upsertCustomFieldValues,
  getCustomFieldValuesForProduct,
  getCustomFieldValuesForProducts,
} from '../../database/repositories/productCustomFieldValuesHelper';
import { ProductCustomFieldValueInput } from '../../../domain/entities/ProductCustomField';
import prisma from '../../database/prisma';
import { reconcileLots } from '../../database/repositories/stockLots';
import { applyProductToxicBand } from '../../services/agroLots';
import { companyHasModule } from '../middlewares/moduleMiddleware';
import { getStorageService } from '../../storage';
import { exchangeRateService } from '../../services/ExchangeRateService';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';

/** Filtra los IDs recibidos dejando solo los que pertenecen a la empresa activa. */
async function filterOwnedProductIds(ids: string[], companyId: string): Promise<Set<string>> {
  const owned = await prisma.product.findMany({
    where: { id: { in: ids }, companyId },
    select: { id: true },
  });
  return new Set(owned.map((p) => p.id));
}

/**
 * Costo en dólares. Si llega un costUSD NUEVO, el costo en pesos se pisa con
 * la cotización del día y se guarda la cotización usada. Si no cambia, el
 * costo en pesos de un producto dolarizado no se toca (ni aunque venga en el
 * body): cuando sube el dólar se recalcula A MANO con
 * POST /products/recalculate-usd-costs. Sin cotización disponible se guarda el
 * USD y queda el costo en pesos que vino, hasta el próximo recálculo.
 *
 * Si llega `rateIn` (cotización elegida/editada por el usuario en la ficha) se
 * respeta: se guarda esa cotización y el costo en pesos que vino en el body
 * (o USD × cotización si no vino).
 */
async function applyUsdCost(
  data: Record<string, unknown>,
  costUSD: number | null | undefined,
  prevCostUSD: unknown,
  rateIn?: number | null,
): Promise<void> {
  const wasDollarized = prevCostUSD != null;
  if (costUSD != null && costUSD > 0 && rateIn != null && rateIn > 0) {
    data.costUSD = new Decimal(costUSD);
    data.costUsdRate = new Decimal(rateIn);
    if (data.cost == null) data.cost = new Decimal(Math.round(costUSD * rateIn * 100) / 100);
    return;
  }
  if (costUSD === undefined) {
    if (wasDollarized) delete data.cost;
    return;
  }
  if (costUSD == null || costUSD <= 0) {
    data.costUSD = null;
    data.costUsdRate = null;
    return;
  }
  if (wasDollarized && Number(prevCostUSD) === costUSD) {
    delete data.cost;
    return;
  }
  data.costUSD = new Decimal(costUSD);
  const rate = await exchangeRateService.getUsdRate();
  if (rate) {
    data.cost = new Decimal(Math.round(costUSD * rate.rate * 100) / 100);
    data.costUsdRate = new Decimal(rate.rate);
  } else {
    data.costUsdRate = null;
  }
}

function parseCustomFieldsPayload(body: any): ProductCustomFieldValueInput[] | null {
  if (!Array.isArray(body?.customFields)) return null;
  return body.customFields
    .filter((cf: any) => cf && typeof cf.fieldId === 'string')
    .map((cf: any) => ({
      fieldId: cf.fieldId,
      value: cf.value === undefined || cf.value === null ? null : String(cf.value),
    }));
}

export class ProductController {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');

      const existingProduct = await productRepository.findBySku(req.body.sku, req.companyId!);
      if (existingProduct) {
        throw new ConflictError('Ya existe un producto con este código en tu empresa');
      }

      const usdData: Record<string, unknown> = { cost: new Decimal(req.body.cost) };
      await applyUsdCost(usdData, req.body.costUSD, null, req.body.costUsdRate);

      const product = await productRepository.create({
        sku: req.body.sku,
        name: req.body.name,
        companyId: req.companyId,
        description: req.body.description ?? null,
        rubroId: req.body.rubroId ?? null,
        brandId: req.body.brandId ?? null,
        categoryId: req.body.categoryId ?? null,
        supplierId: req.body.supplierId ?? null,
        barcode: req.body.barcode ?? null,
        unit: req.body.unit ?? null,
        internalNotes: req.body.internalNotes ?? null,
        price: new Decimal(req.body.price),
        salePriceUSD: req.body.salePriceUSD != null ? new Decimal(req.body.salePriceUSD) : null,
        ...usdData,
        taxRate: new Decimal(req.body.taxRate ?? 21),
        trackStock: req.body.trackStock ?? true,
        trackLots: req.body.trackLots === true,
        isActive: req.body.isActive ?? true,
        priceContext: { source: 'CREATE', userId: req.user?.userId },
      } as any);

      if (req.body.toxicBand && req.companyId && await companyHasModule(req.companyId, 'agroquimicos')) {
        await applyProductToxicBand(product.id, req.body.toxicBand);
        Object.assign(product, await productRepository.findById(product.id, req.companyId));
      }

      const customFields = parseCustomFieldsPayload(req.body);
      if (customFields && customFields.length > 0 && req.companyId) {
        await upsertCustomFieldValues(product.id, customFields, req.companyId);
      }

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'CREATE',
        entity: 'Product',
        entityId: product.id,
        description: `Producto ${product.name} (${product.sku}) creado`,
      });

      const enriched = { ...product, customFieldValues: await getCustomFieldValuesForProduct(product.id) };
      res.status(201).json({
        status: 'success',
        data: enriched,
      });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');
      const product = await productRepository.findById(req.params.id, req.companyId);

      if (!product) {
        throw new NotFoundError('Product');
      }

      const enriched = { ...product, customFieldValues: await getCustomFieldValuesForProduct(product.id) };
      res.json({
        status: 'success',
        data: enriched,
      });
    } catch (error) {
      next(error);
    }
  }

  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');
      const { page, limit, ...filters } = req.query;

      const result = await productRepository.findAll(
        { page: Number(page) || 1, limit: Number(limit) || 10 },
        { ...(filters as Record<string, string>), companyId: req.companyId }
      );

      const includeFields = req.query.includeCustomFields === 'true';
      let data = result.data;
      if (includeFields && data.length > 0) {
        const valuesMap = await getCustomFieldValuesForProducts(data.map((p) => p.id));
        data = data.map((p) => ({ ...p, customFieldValues: valuesMap.get(p.id) ?? [] }));
      }

      res.json({
        status: 'success',
        ...result,
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');

      const existingProduct = await productRepository.findById(req.params.id, req.companyId);
      if (!existingProduct) {
        throw new NotFoundError('Product');
      }

      if (req.body.sku && req.body.sku !== existingProduct.sku) {
        const productWithSku = await productRepository.findBySku(req.body.sku, req.companyId!);
        if (productWithSku) {
          throw new ConflictError('Ya existe un producto con este código en tu empresa');
        }
      }

      const updateData: Record<string, unknown> = {};
      if (req.body.sku !== undefined) updateData.sku = req.body.sku;
      if (req.body.name !== undefined) updateData.name = req.body.name;
      if (req.body.description !== undefined) updateData.description = req.body.description;
      if (req.body.rubroId !== undefined) updateData.rubroId = req.body.rubroId;
      if (req.body.brandId !== undefined) updateData.brandId = req.body.brandId;
      if (req.body.categoryId !== undefined) updateData.categoryId = req.body.categoryId;
      if (req.body.supplierId !== undefined) updateData.supplierId = req.body.supplierId;
      if (req.body.barcode !== undefined) updateData.barcode = req.body.barcode;
      if (req.body.unit !== undefined) updateData.unit = req.body.unit;
      if (req.body.internalNotes !== undefined) updateData.internalNotes = req.body.internalNotes;
      if (req.body.cost !== undefined) updateData.cost = new Decimal(req.body.cost);
      if (req.body.price !== undefined) updateData.price = new Decimal(req.body.price);
      if (req.body.salePriceUSD !== undefined) updateData.salePriceUSD = req.body.salePriceUSD != null ? new Decimal(req.body.salePriceUSD) : null;
      if (req.body.taxRate !== undefined) updateData.taxRate = new Decimal(req.body.taxRate);
      if (req.body.trackStock !== undefined) updateData.trackStock = req.body.trackStock;
      if (req.body.trackLots !== undefined) updateData.trackLots = req.body.trackLots;
      if (req.body.isActive !== undefined) updateData.isActive = req.body.isActive;
      await applyUsdCost(updateData, req.body.costUSD, (existingProduct as any).costUSD, req.body.costUsdRate);
      updateData.priceContext = { source: 'MANUAL', userId: req.user?.userId };

      const product = await productRepository.update(req.params.id, updateData);

      // Al activar lotes, el stock que ya había queda en el lote S/L (y si se
      // reactivan, los lotes se vuelven a cuadrar con el stock actual).
      if (req.body.trackLots === true && !(existingProduct as any).trackLots) {
        await prisma.$transaction((tx) => reconcileLots(tx, product.id));
      }

      // Agroquímicos: la banda puede forzar stock + lotes (eso también cuadra los lotes).
      if (req.body.toxicBand !== undefined && req.companyId && await companyHasModule(req.companyId, 'agroquimicos')) {
        await applyProductToxicBand(product.id, req.body.toxicBand ?? null);
        Object.assign(product, await productRepository.findById(product.id, req.companyId));
      }

      const customFields = parseCustomFieldsPayload(req.body);
      if (customFields && req.companyId) {
        await upsertCustomFieldValues(product.id, customFields, req.companyId);
      }

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Product',
        entityId: product.id,
        description: `Producto ${product.name} actualizado`,
      });

      const enriched = { ...product, customFieldValues: await getCustomFieldValuesForProduct(product.id) };
      res.json({
        status: 'success',
        data: enriched,
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkUpdatePrices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');
      const updates: Array<{ id: string; price?: number; cost?: number; costUSD?: number | null; salePriceUSD?: number | null }> = req.body.updates;

      if (!Array.isArray(updates) || updates.length === 0) {
        res.status(400).json({ status: 'error', message: 'No hay actualizaciones' });
        return;
      }

      // Además de filtrar por empresa trae el costUSD vigente (ver applyUsdCost).
      const owned = await prisma.$queryRaw<{ id: string; costUSD: Prisma.Decimal | null }[]>`
        SELECT id, "costUSD" FROM products
        WHERE id IN (${Prisma.join(updates.map((u) => u.id))}) AND "companyId" = ${req.companyId!}
      `;
      const prevCostUSD = new Map(owned.map((r) => [r.id, r.costUSD]));
      const ownedUpdates = updates.filter((u) => prevCostUSD.has(u.id));
      // Una sola operación en el historial de precios: se puede deshacer entera.
      const priceContext = { source: 'BULK' as const, userId: req.user?.userId, ref: randomUUID() };

      await Promise.all(
        ownedUpdates.map(async ({ id, price, cost, costUSD, salePriceUSD }) => {
          const data: Record<string, unknown> = {};
          if (price        !== undefined) data.price       = new Decimal(price);
          if (cost         !== undefined) data.cost        = new Decimal(cost);
          if (salePriceUSD !== undefined) data.salePriceUSD = salePriceUSD != null ? new Decimal(salePriceUSD) : null;
          await applyUsdCost(data, costUSD, prevCostUSD.get(id));
          if (Object.keys(data).length === 0) return;
          await productRepository.update(id, { ...data, priceContext });
        })
      );

      res.json({ status: 'success', updated: ownedUpdates.length, ref: priceContext.ref });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /products/usd-costs/summary
   * Cuántos productos tienen costo en USD y con qué cotización se calculó su
   * costo en pesos — lo muestra el modal de "Recalcular costos USD".
   */
  async usdCostSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [row] = await prisma.$queryRaw<{ count: number; minRate: Prisma.Decimal | null; maxRate: Prisma.Decimal | null }[]>`
        SELECT COUNT(*)::int AS count, MIN("costUsdRate") AS "minRate", MAX("costUsdRate") AS "maxRate"
        FROM products
        WHERE "companyId" = ${req.companyId!} AND "costUSD" IS NOT NULL
      `;
      res.json({
        status: 'success',
        data: {
          count: row?.count ?? 0,
          minRate: row?.minRate != null ? Number(row.minRate) : null,
          maxRate: row?.maxRate != null ? Number(row.maxRate) : null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /products/recalculate-usd-costs  { rate?, keepMargin? }
   * Recalcula el costo en pesos de TODOS los productos con costo en USD de la
   * empresa: cost = costUSD × cotización. Sin `rate` usa la cotización del día.
   * Con `keepMargin` el precio de venta acompaña al costo en la misma
   * proporción (mantiene el margen). Un único UPDATE en la base.
   */
  async recalculateUsdCosts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const keepMargin = req.body?.keepMargin === true;
      let rate = Number(req.body?.rate);
      if (req.body?.rate == null || req.body?.rate === '') {
        const today = await exchangeRateService.getUsdRate();
        if (!today) {
          res.status(400).json({ status: 'error', message: 'No se pudo obtener la cotización del día; ingresala a mano' });
          return;
        }
        rate = today.rate;
      }
      if (!Number.isFinite(rate) || rate <= 0) {
        res.status(400).json({ status: 'error', message: 'Cotización inválida' });
        return;
      }

      const r = new Prisma.Decimal(rate);
      // En el SET, `cost` y `price` se leen con su valor ANTERIOR (Postgres).
      const updated = await prisma.$executeRaw`
        UPDATE products SET
          price = CASE WHEN ${keepMargin} AND cost > 0
                       THEN ROUND(price * ROUND("costUSD" * ${r}::numeric, 2) / cost, 2)
                       ELSE price END,
          cost = ROUND("costUSD" * ${r}::numeric, 2),
          "costUsdRate" = ${r}::numeric,
          "priceUpdatedAt" = NOW(),
          "priceCtxSource" = 'USD_RECALC', "priceCtxUserId" = ${req.user?.userId ?? null}, "priceCtxRef" = ${randomUUID()},
          "updatedAt" = NOW()
        WHERE "companyId" = ${req.companyId!} AND "costUSD" IS NOT NULL
      `;

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Product',
        entityId: 'recalculate-usd-costs',
        description: `Recálculo de costos USD de ${updated} producto(s) a $${rate}${keepMargin ? ' (manteniendo margen)' : ''}`,
      }).catch(() => { /* log no crítico */ });

      res.json({ status: 'success', data: { updated, rate } });
    } catch (error) {
      next(error);
    }
  }

  /** Bulk-set fields (marca, alícuota, rubro/subrubro, estado) on many products at once. */
  async bulkUpdate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');
      const ids: string[] = req.body.ids;
      const data: { brandId?: string | null; taxRate?: number; rubroId?: string | null; supplierId?: string | null; isActive?: boolean } = req.body.data ?? {};

      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ status: 'error', message: 'No hay productos seleccionados' });
        return;
      }

      const patch: Record<string, unknown> = {};
      if (data.brandId    !== undefined) patch.brandId    = data.brandId || null;
      if (data.rubroId    !== undefined) patch.rubroId    = data.rubroId || null;
      if (data.supplierId !== undefined) patch.supplierId = data.supplierId || null;
      if (data.taxRate    !== undefined) patch.taxRate    = new Decimal(data.taxRate);
      if (data.isActive   !== undefined) patch.isActive   = data.isActive;

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ status: 'error', message: 'No hay campos para actualizar' });
        return;
      }

      const ownedIds = await filterOwnedProductIds(ids, req.companyId!);
      const ownedList = ids.filter((id) => ownedIds.has(id));

      await Promise.all(ownedList.map((id) => productRepository.update(id, patch as any)));

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Product',
        entityId: ids[0],
        description: `Actualización masiva de ${ids.length} producto(s): ${Object.keys(patch).join(', ')}`,
      }).catch(() => { /* log no crítico */ });

      res.json({ status: 'success', updated: ids.length });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Igual que bulkUpdate pero en vez de una lista de ids, aplica el cambio a
   * TODOS los productos que matchean un filtro — sin traerlos al navegador.
   * Escala sin importar cuántos sean (un único UPDATE en la base).
   */
  async bulkUpdateByFilter(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');
      const rawFilters = req.body.filters ?? {};
      const data: { brandId?: string | null; taxRate?: number; rubroId?: string | null; supplierId?: string | null; isActive?: boolean } = req.body.data ?? {};

      const patch: Record<string, unknown> = {};
      if (data.brandId    !== undefined) patch.brandId    = data.brandId || null;
      if (data.rubroId    !== undefined) patch.rubroId    = data.rubroId || null;
      if (data.supplierId !== undefined) patch.supplierId = data.supplierId || null;
      if (data.taxRate    !== undefined) patch.taxRate    = new Decimal(data.taxRate);
      if (data.isActive   !== undefined) patch.isActive   = data.isActive;

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ status: 'error', message: 'No hay campos para actualizar' });
        return;
      }

      const filters = {
        search:     rawFilters.search || undefined,
        rubroId:    rawFilters.rubroId || undefined,
        brandId:    rawFilters.brandId || undefined,
        supplierId: rawFilters.supplierId || undefined,
        isActive:   rawFilters.isActive,
        minPrice:   rawFilters.minPrice,
        maxPrice:   rawFilters.maxPrice,
        companyId:  req.companyId,
      };

      const updated = await productRepository.updateByFilter(filters, patch as any);

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Product',
        entityId: 'bulk-by-filter',
        description: `Actualización masiva por filtro de ${updated} producto(s): ${Object.keys(patch).join(', ')}`,
      }).catch(() => { /* log no crítico */ });

      res.json({ status: 'success', updated });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const productRepository = container.resolve<IProductRepository>('ProductRepository');

      const existingProduct = await productRepository.findById(req.params.id, req.companyId);
      if (!existingProduct) {
        throw new NotFoundError('Product');
      }

      await productRepository.delete(req.params.id);

      // El producto ya no existe: su imagen quedaría ocupando (y facturando)
      // lugar en el bucket para siempre. Si el borrado del objeto falla no se
      // propaga — el producto sí se eliminó y el usuario no puede reintentarlo.
      if (existingProduct.imageKey) {
        try {
          await getStorageService().delete(existingProduct.imageKey);
        } catch (err) {
          console.error(`[storage] no se pudo borrar el objeto ${existingProduct.imageKey}:`, err);
        }
      }

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'DELETE',
        entity: 'Product',
        entityId: req.params.id,
        description: `Producto ${existingProduct.name} (${existingProduct.sku}) eliminado`,
      });

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
