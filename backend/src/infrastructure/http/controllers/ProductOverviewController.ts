import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../../database/prisma';
import { NotFoundError } from '../../../shared/errors/AppError';
import { arsFactorSql } from '../../../shared/utils/money';
import { container } from '../../../container';
import type { IWarehouseRepository } from '../../../domain/repositories/IWarehouseRepository';

// A pesos con la cotización del comprobante (en ARS siempre 1).
const fxSql = arsFactorSql;

/**
 * GET /products/:id/overview — todo lo que hace falta para la ficha del
 * producto en una sola respuesta: stock por depósito, últimos movimientos,
 * últimas compras (proveedor y costo), ventas de los últimos 12 meses por mes y
 * clientes que más lo compran.
 *
 * Ventas = facturas emitidas (NC restan) + órdenes de pedido no convertidas,
 * el mismo criterio que el Dashboard y el reporte de ventas; importes netos de
 * IVA y en pesos con la cotización de cada comprobante.
 */
export class ProductOverviewController {
  async overview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.companyId!;
      const productId = req.params.id;
      const [product] = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM products WHERE id = ${productId} AND "companyId" = ${companyId}`;
      if (!product) throw new NotFoundError('Producto');

      const fiscal = req.fiscalMode ?? null;
      const invFiscal = fiscal ? Prisma.sql`AND i."fiscalMode" = ${fiscal}` : Prisma.empty;
      const opFiscal  = fiscal ? Prisma.sql`AND op."fiscalMode" = ${fiscal}` : Prisma.empty;
      const since = new Date();
      since.setMonth(since.getMonth() - 11, 1);
      since.setHours(0, 0, 0, 0);

      // Líneas vendidas del producto en los últimos 12 meses (factura + OP sin convertir).
      const salesLines = Prisma.sql`
        SELECT i.date, i."customerId",
               (CASE WHEN i.type::text LIKE 'NOTA_CREDITO%' THEN -1 ELSE 1 END) * ii.quantity AS qty,
               (CASE WHEN i.type::text LIKE 'NOTA_CREDITO%' THEN -1 ELSE 1 END) * ii.subtotal * ${fxSql('i')} AS net
        FROM invoice_items ii
        JOIN invoices i ON i.id = ii."invoiceId"
        WHERE ii."productId" = ${productId} AND i."companyId" = ${companyId}
          AND i.status::text NOT IN ('CANCELLED', 'DRAFT') AND i.date >= ${since} ${invFiscal}
        UNION ALL
        SELECT op.date, op."customerId", opi.quantity AS qty, opi.subtotal * ${fxSql('op')} AS net
        FROM orden_pedido_items opi
        JOIN orden_pedidos op ON op.id = opi."ordenPedidoId"
        WHERE opi."productId" = ${productId} AND op."companyId" = ${companyId}
          AND op.status::text IN ('CONFIRMED', 'PARTIALLY_PAID', 'PAID') AND op."invoiceId" IS NULL
          AND op.date >= ${since} ${opFiscal}
      `;

      const [stock, movements, purchases, monthly, topCustomers, lastSale] = await Promise.all([
        prisma.$queryRaw<any[]>`
          SELECT w.id AS "warehouseId", w.name AS "warehouseName",
                 SUM(s.quantity)::float AS quantity, SUM(s."reservedQuantity")::float AS reserved,
                 MAX(s."minQuantity")::float AS "minQuantity"
          FROM stocks s JOIN warehouses w ON w.id = s."warehouseId"
          WHERE s."productId" = ${productId} AND w."companyId" = ${companyId}
          GROUP BY w.id, w.name, w."isDefault"
          ORDER BY w."isDefault" DESC, w.name`,

        prisma.$queryRaw<any[]>`
          SELECT sm.id, sm."createdAt", sm.type::text AS type, sm.quantity::float AS quantity,
                 sm."newQuantity"::float AS "newQuantity", sm.reason, sm."referenceId",
                 w.name AS "warehouseName", u.name AS "userName"
          FROM stock_movements sm
          JOIN warehouses w ON w.id = sm."warehouseId" AND w."companyId" = ${companyId}
          LEFT JOIN users u ON u.id = sm."userId"
          WHERE sm."productId" = ${productId}
          ORDER BY sm."createdAt" DESC
          LIMIT 15`,

        // Facturas de compra con el producto en la línea + remitos de compra
        // que no estén ya representados por una de esas facturas.
        prisma.$queryRaw<any[]>`
          SELECT * FROM (
            SELECT 'INVOICE' AS kind, pi.id, pi.number, pi.date, s.id AS "supplierId", s.name AS "supplierName",
                   ii.quantity::float AS quantity,
                   (ii.subtotal / NULLIF(ii.quantity, 0) * (1 - pi."discountPct" / 100))::float AS "unitCost",
                   pi.currency, pi."exchangeRate"::float AS "exchangeRate"
            FROM purchase_invoice_items ii
            JOIN purchase_invoices pi ON pi.id = ii."purchaseInvoiceId"
            LEFT JOIN suppliers s ON s.id = pi."supplierId"
            WHERE ii."productId" = ${productId} AND pi."companyId" = ${companyId} AND pi.type NOT LIKE 'NOTA_%'
            UNION ALL
            SELECT 'REMITO', r.id, r.number, r.date, s.id, s.name,
                   COALESCE(ri."receivedQuantity", ri.quantity)::float, NULLIF(ri."unitPrice", 0)::float, 'ARS', 1
            FROM purchase_remito_items ri
            JOIN purchase_remitos r ON r.id = ri."remitoId"
            LEFT JOIN suppliers s ON s.id = r."supplierId"
            WHERE ri."productId" = ${productId} AND r."companyId" = ${companyId}
              AND r.status NOT IN ('CANCELLED', 'REJECTED')
              AND NOT EXISTS (
                SELECT 1 FROM purchase_invoice_remitos pir
                JOIN purchase_invoice_items ii2 ON ii2."purchaseInvoiceId" = pir."purchaseInvoiceId" AND ii2."productId" = ri."productId"
                WHERE pir."remitoId" = r.id)
          ) x
          ORDER BY date DESC
          LIMIT 10`,

        prisma.$queryRaw<{ month: string; quantity: number; net: number }[]>`
          SELECT to_char(date_trunc('month', l.date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Argentina/Buenos_Aires'), 'YYYY-MM') AS month,
                 SUM(l.qty)::float AS quantity, SUM(l.net)::float AS net
          FROM (${salesLines}) l
          GROUP BY 1 ORDER BY 1`,

        prisma.$queryRaw<any[]>`
          SELECT c.id, c.name, SUM(l.qty)::float AS quantity, SUM(l.net)::float AS net
          FROM (${salesLines}) l
          JOIN customers c ON c.id = l."customerId"
          GROUP BY c.id, c.name
          HAVING SUM(l.net) > 0
          ORDER BY SUM(l.net) DESC
          LIMIT 5`,

        // Última venta sin límite de fecha (puede ser anterior a los 12 meses).
        prisma.$queryRaw<{ date: Date | null }[]>`
          SELECT MAX(d) AS date FROM (
            SELECT MAX(i.date) AS d FROM invoice_items ii JOIN invoices i ON i.id = ii."invoiceId"
            WHERE ii."productId" = ${productId} AND i."companyId" = ${companyId}
              AND i.status::text NOT IN ('CANCELLED', 'DRAFT') AND i.type::text NOT LIKE 'NOTA_CREDITO%' ${invFiscal}
            UNION ALL
            SELECT MAX(op.date) FROM orden_pedido_items opi JOIN orden_pedidos op ON op.id = opi."ordenPedidoId"
            WHERE opi."productId" = ${productId} AND op."companyId" = ${companyId}
              AND op.status::text IN ('CONFIRMED', 'PARTIALLY_PAID', 'PAID') AND op."invoiceId" IS NULL ${opFiscal}
          ) t`,
      ]);

      // Los 12 meses completos, con cero donde no hubo ventas.
      const byMonth = new Map(monthly.map((m) => [m.month, m]));
      const months: { month: string; quantity: number; net: number }[] = [];
      const d = new Date(since);
      for (let i = 0; i < 12; i++) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        months.push({ month: key, quantity: byMonth.get(key)?.quantity ?? 0, net: byMonth.get(key)?.net ?? 0 });
        d.setMonth(d.getMonth() + 1);
      }
      const units = months.reduce((a, m) => a + m.quantity, 0);
      const net = months.reduce((a, m) => a + m.net, 0);

      res.json({
        status: 'success',
        data: {
          stock,
          movements,
          purchases,
          sales: {
            months,
            units,
            net,
            avgUnitPrice: units > 0 ? net / units : null,
            lastSaleDate: lastSale[0]?.date ?? null,
            topCustomers,
          },
        },
      });
    } catch (error) { next(error); }
  }

  /**
   * GET /products/:id/stock-breakdown?variantId= — existencias para el modal
   * de factura / orden de pedido: stock, reservado y disponible por depósito,
   * y qué comprobantes retienen lo reservado.
   *
   * Las reservas no dejan movimiento (solo suben `stocks.reservedQuantity`), así
   * que se reconstruyen desde los comprobantes que reservan:
   *  - facturas RESERVE emitidas que no vienen de una OP ni de remitos (la de OP
   *    no reserva: la reserva es de la OP);
   *  - órdenes de pedido RESERVE no canceladas.
   * Cada una retiene lo pedido menos lo que ya resolvieron sus remitos RESERVE:
   * lo entregado (salió del stock) y, si el remito se anuló, todo lo del remito
   * (la anulación liberó lo pendiente). Lo que `stocks` tenga reservado y no se
   * pueda atribuir (datos viejos, otro modo fiscal) va como `unattributed`.
   * Sin `variantId` suma todas las variantes del producto.
   */
  async stockBreakdown(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.companyId!;
      const productId = req.params.id;
      // variantId=<id>: esa variante · variantId=none: sin variante (lo que
      // descuenta una línea sin variante elegida) · ausente: todas sumadas.
      const rawVariant = typeof req.query.variantId === 'string' && req.query.variantId ? req.query.variantId : null;
      const noVariant = rawVariant === 'none';
      const variantId = noVariant ? null : rawVariant;

      const [product] = await prisma.$queryRaw<{ id: string; name: string; sku: string | null; barcode: string | null; trackStock: boolean; hasVariants: boolean }[]>`
        SELECT p.id, p.name, p.sku, p.barcode, p."trackStock",
               EXISTS (SELECT 1 FROM product_variants v WHERE v."productId" = p.id) AS "hasVariants"
        FROM products p WHERE p.id = ${productId} AND p."companyId" = ${companyId}`;
      if (!product) throw new NotFoundError('Producto');

      const stockVariant = variantId ? Prisma.sql`AND s."variantId" = ${variantId}`
        : noVariant ? Prisma.sql`AND s."variantId" IS NULL` : Prisma.empty;
      const itemVariant = (alias: string) =>
        variantId ? Prisma.sql`AND ${Prisma.raw(alias)}."variantId" = ${variantId}`
          : noVariant ? Prisma.sql`AND ${Prisma.raw(alias)}."variantId" IS NULL` : Prisma.empty;

      // Depósitos activos de la empresa (aunque no tengan fila de stock) más los
      // inactivos que todavía tienen algo.
      const warehouses = await prisma.$queryRaw<{
        warehouseId: string; warehouseName: string; isDefault: boolean; isActive: boolean;
        quantity: number; reserved: number; minQuantity: number | null;
      }[]>`
        SELECT w.id AS "warehouseId", w.name AS "warehouseName", w."isDefault", w."isActive",
               COALESCE(SUM(s.quantity), 0)::float AS quantity,
               COALESCE(SUM(s."reservedQuantity"), 0)::float AS reserved,
               MAX(s."minQuantity")::float AS "minQuantity"
        FROM warehouses w
        LEFT JOIN stocks s ON s."warehouseId" = w.id AND s."productId" = ${productId} ${stockVariant}
        WHERE w."companyId" = ${companyId}
        GROUP BY w.id, w.name, w."isDefault", w."isActive"
        HAVING w."isActive" OR COALESCE(SUM(s.quantity), 0) <> 0 OR COALESCE(SUM(s."reservedQuantity"), 0) <> 0
        ORDER BY w."isDefault" DESC, w.name`;

      const warehouseRepo = container.resolve<IWarehouseRepository>('WarehouseRepository');
      const defaultWarehouseId = (await warehouseRepo.findDefaultOrFirstActive(companyId))?.id ?? null;

      const fiscal = req.fiscalMode ?? null;
      const invFiscal = fiscal ? Prisma.sql`AND i."fiscalMode" = ${fiscal}` : Prisma.empty;
      const opFiscal = fiscal ? Prisma.sql`AND op."fiscalMode" = ${fiscal}` : Prisma.empty;

      const docs = await prisma.$queryRaw<{
        kind: 'INVOICE' | 'ORDEN_PEDIDO'; id: string; number: string; date: Date;
        customerName: string | null; warehouseId: string | null; ordered: number; resolved: number;
      }[]>`
        SELECT 'INVOICE' AS kind, i.id, i.number, i.date, c.name AS "customerName",
               COALESCE(i."warehouseId", ${defaultWarehouseId}) AS "warehouseId",
               SUM(ii.quantity)::float AS ordered,
               COALESCE((
                 SELECT SUM(CASE WHEN r.status::text = 'CANCELLED' THEN ri.quantity ELSE ri."deliveredQuantity" END)
                 FROM remito_items ri JOIN remitos r ON r.id = ri."remitoId"
                 WHERE r."invoiceId" = i.id AND r."stockBehavior"::text = 'RESERVE'
                   AND ri."productId" = ${productId} ${itemVariant('ri')}
               ), 0)::float AS resolved
        FROM invoice_items ii
        JOIN invoices i ON i.id = ii."invoiceId"
        LEFT JOIN customers c ON c.id = i."customerId"
        WHERE ii."productId" = ${productId} ${itemVariant('ii')}
          AND i."companyId" = ${companyId} ${invFiscal}
          AND i."stockBehavior" = 'RESERVE'
          AND i.type::text LIKE 'FACTURA%'
          AND i.status::text NOT IN ('CANCELLED', 'DRAFT')
          AND i."ordenPedidoId" IS NULL
          AND NOT EXISTS (SELECT 1 FROM remitos rb WHERE rb."billedInvoiceId" = i.id)
        GROUP BY i.id, i.number, i.date, c.name, i."warehouseId"
        UNION ALL
        SELECT 'ORDEN_PEDIDO' AS kind, op.id, op.number, op.date, c.name AS "customerName",
               COALESCE(op."warehouseId", ${defaultWarehouseId}) AS "warehouseId",
               SUM(opi.quantity)::float AS ordered,
               COALESCE((
                 SELECT SUM(CASE WHEN r.status::text = 'CANCELLED' THEN ri.quantity ELSE ri."deliveredQuantity" END)
                 FROM remito_items ri JOIN remitos r ON r.id = ri."remitoId"
                 WHERE r."ordenPedidoId" = op.id AND r."stockBehavior"::text = 'RESERVE'
                   AND ri."productId" = ${productId} ${itemVariant('ri')}
               ), 0)::float AS resolved
        FROM orden_pedido_items opi
        JOIN orden_pedidos op ON op.id = opi."ordenPedidoId"
        LEFT JOIN customers c ON c.id = op."customerId"
        WHERE opi."productId" = ${productId} ${itemVariant('opi')}
          AND op."companyId" = ${companyId} ${opFiscal}
          AND op."stockBehavior" = 'RESERVE'
          AND op.status <> 'CANCELLED'
        GROUP BY op.id, op.number, op.date, c.name, op."warehouseId"
        ORDER BY date`;

      const whName = new Map(warehouses.map((w) => [w.warehouseId, w.warehouseName]));
      const reservations = docs
        .map((d) => ({
          kind: d.kind,
          id: d.id,
          number: d.number,
          date: d.date,
          customerName: d.customerName,
          warehouseId: d.warehouseId,
          warehouseName: d.warehouseId ? whName.get(d.warehouseId) ?? null : null,
          quantity: round2(d.ordered - d.resolved),
        }))
        .filter((r) => r.quantity > 0);

      const attributed = new Map<string, number>();
      for (const r of reservations) {
        if (r.warehouseId) attributed.set(r.warehouseId, (attributed.get(r.warehouseId) ?? 0) + r.quantity);
      }
      const unattributed = warehouses
        .map((w) => ({
          warehouseId: w.warehouseId,
          warehouseName: w.warehouseName,
          quantity: round2(w.reserved - (attributed.get(w.warehouseId) ?? 0)),
        }))
        .filter((u) => u.quantity > 0);

      const rows = warehouses.map((w) => ({ ...w, available: round2(w.quantity - w.reserved) }));
      const totals = rows.reduce(
        (a, w) => ({ quantity: a.quantity + w.quantity, reserved: a.reserved + w.reserved, available: a.available + w.available }),
        { quantity: 0, reserved: 0, available: 0 },
      );

      res.json({
        status: 'success',
        data: {
          product,
          variantId: noVariant ? 'none' : variantId,
          defaultWarehouseId,
          warehouses: rows,
          totals: { quantity: round2(totals.quantity), reserved: round2(totals.reserved), available: round2(totals.available) },
          reservations,
          unattributed,
        },
      });
    } catch (error) { next(error); }
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
