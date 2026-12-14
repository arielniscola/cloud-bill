import { assertProductInCompany, assertWarehouseInCompany } from '../utils/tenantRefs';
import { Request, Response, NextFunction } from 'express';
import { container } from 'tsyringe';
import { IStockRepository } from '../../../domain/repositories/IWarehouseRepository';
import { IActivityLogRepository } from '../../../domain/repositories/IActivityLogRepository';
import { NotFoundError } from '../../../shared/errors/AppError';
import { toxicBandsOf } from '../../services/agroLots';

export class StockController {
  async getStock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      const { productId, warehouseId } = req.params;

      const stock = await stockRepository.getStock(productId, warehouseId);

      if (!stock) {
        throw new NotFoundError('Stock');
      }

      res.json({
        status: 'success',
        data: stock,
      });
    } catch (error) {
      next(error);
    }
  }

  async getStockByProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      await assertProductInCompany(req.params.productId, req.companyId);
      const stocks = await stockRepository.getStockByProduct(req.params.productId);

      res.json({
        status: 'success',
        data: stocks,
      });
    } catch (error) {
      next(error);
    }
  }

  async getStockByWarehouse(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      await assertWarehouseInCompany(req.params.warehouseId, req.companyId);
      const stocks = await stockRepository.getStockByWarehouse(req.params.warehouseId);
      // Módulo agroquímicos: la banda del producto (el conteo pide lote según ella).
      const bands = await toxicBandsOf([...new Set(stocks.map((s) => s.productId))]);
      const data = bands.size === 0 ? stocks : stocks.map((s: any) => (
        s.product ? { ...s, product: { ...s.product, toxicBand: bands.get(s.productId) ?? null } } : s
      ));

      res.json({
        status: 'success',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async addMovement(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');

      const movement = await stockRepository.addMovement({
        productId: req.body.productId,
        warehouseId: req.body.warehouseId,
        type: req.body.type,
        quantity: req.body.quantity,
        reason: req.body.reason,
        userId: req.user?.userId,
        variantId: req.body.variantId ?? null,
        lots: req.body.lots,
      });

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'CREATE',
        entity: 'StockMovement',
        entityId: movement.id,
        description: `Movimiento de stock ${req.body.type} (cant: ${req.body.quantity})`,
        metadata: { type: req.body.type, quantity: req.body.quantity, productId: req.body.productId, warehouseId: req.body.warehouseId },
      });

      res.status(201).json({
        status: 'success',
        data: movement,
      });
    } catch (error) {
      next(error);
    }
  }

  async transfer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');

      await stockRepository.transfer(
        req.body.productId,
        req.body.fromWarehouseId,
        req.body.toWarehouseId,
        req.body.quantity,
        req.user?.userId,
        req.body.variantId ?? null,
        req.body.lots,
        req.body.reason ?? null
      );

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'TRANSFER',
        entity: 'Stock',
        entityId: req.body.productId,
        description: `Transferencia de stock (cant: ${req.body.quantity})`,
        metadata: { productId: req.body.productId, fromWarehouseId: req.body.fromWarehouseId, toWarehouseId: req.body.toWarehouseId, quantity: req.body.quantity },
      });

      res.json({
        status: 'success',
        message: 'Transfer completed successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  async getMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      const { page, limit, productId, warehouseId, type, startDate, endDate } = req.query;

      const result = await stockRepository.getMovements(
        {
          productId: productId as string,
          warehouseId: warehouseId as string,
          type: type as string,
          startDate: startDate as string,
          endDate: endDate as string,
          companyId: req.companyId,
        } as any,
        { page: Number(page) || 1, limit: Number(limit) || 10 }
      );

      res.json({
        status: 'success',
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getLowStock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      const { warehouseId } = req.query;

      const stocks = await (stockRepository as any).getLowStockItems(warehouseId as string, req.companyId);

      res.json({
        status: 'success',
        data: stocks,
      });
    } catch (error) {
      next(error);
    }
  }

  async setMinQuantity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      const { productId, warehouseId } = req.params;

      const stock = await stockRepository.setMinQuantity(
        productId,
        warehouseId,
        req.body.minQuantity
      );

      res.json({
        status: 'success',
        data: stock,
      });
    } catch (error) {
      next(error);
    }
  }

  async adjustBulk(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');

      await stockRepository.adjustBulk(
        req.body.warehouseId,
        req.body.items,
        req.body.reason,
        req.user?.userId
      );

      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Stock',
        entityId: req.body.warehouseId,
        description: `Ajuste de inventario (${req.body.items.length} productos) — ${req.body.reason || 'Sin motivo'}`,
        metadata: { warehouseId: req.body.warehouseId, itemCount: req.body.items.length, reason: req.body.reason },
      });

      res.json({
        status: 'success',
        message: 'Ajuste de inventario aplicado correctamente',
      });
    } catch (error) {
      next(error);
    }
  }

  async exportWarehouseStock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stockRepository = container.resolve<IStockRepository>('StockRepository');
      await assertWarehouseInCompany(req.params.warehouseId, req.companyId);
      const csv = await stockRepository.exportWarehouseStock(req.params.warehouseId);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="stock-${req.params.warehouseId}.csv"`);
      res.send('\uFEFF' + csv); // BOM for Excel compatibility
    } catch (error) {
      next(error);
    }
  }
}
