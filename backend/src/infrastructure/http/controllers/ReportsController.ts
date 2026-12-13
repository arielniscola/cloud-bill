import { Request, Response, NextFunction } from 'express';
import { round2, arsFactor } from '../../../shared/utils/money';
import { startOfDay as dayStart, endOfDay as dayEnd, startOfUtcDay, endOfUtcDay, todayIso } from '../../../shared/utils/dateRange';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../database/prisma';
import { AgingRow, bucketizeAging, customerAgingRows } from '../../../shared/helpers/aging';
import {
  aggregateDebtors, endOfDay, startOfDay,
  customerDebtAsOf, customerCreditsAsOf, supplierDebtAsOf, supplierCreditsAsOf,
} from '../../../shared/helpers/debtors';
import { exchangeRateService } from '../../services/ExchangeRateService';
import { humanizeDescription } from '../../../shared/constants/documentLabels';


export class ReportsController {

  // ── GET /reports/cc-movements ────────────────────────────────────
  // Todos los movimientos de cuenta corriente de un día (o rango) en TODAS las
  // cuentas de clientes y/o proveedores. `createdAt` es un instante → bordes de
  // día argentino. Los importes quedan en la moneda de cada cuenta.
  async ccMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const fiscalMode = req.fiscalMode ?? null;
      const { date, dateFrom, dateTo, entity, type } = req.query as Record<string, string | undefined>;
      const from = dayStart((dateFrom || date || todayIso()) as string);
      const to   = dayEnd((dateTo || date || todayIso()) as string);
      if (!from || !to) { res.status(400).json({ status: 'error', message: 'Fecha inválida' }); return; }
      const movType = type === 'DEBIT' || type === 'CREDIT' ? type : null;
      const wantCustomers = entity !== 'SUPPLIERS';
      const wantSuppliers = entity !== 'CUSTOMERS';

      type Row = {
        id: string; createdAt: Date; entityType: 'CUSTOMER' | 'SUPPLIER'; entityId: string; entityName: string;
        type: string; amount: number; balance: number; currency: string; description: string | null;
        kind: string; docNumber: string | null;
      };

      const customerRows = wantCustomers ? await prisma.$queryRaw<Row[]>`
        SELECT am.id, am."createdAt", 'CUSTOMER' AS "entityType", cu.id AS "entityId", cu.name AS "entityName",
               am.type::text AS type, am.amount::float8 AS amount, am.balance::float8 AS balance,
               ca.currency::text AS currency, am.description,
               CASE
                 WHEN am."internalNoteId" IS NOT NULL THEN 'NOTE'
                 WHEN am."reciboId" IS NOT NULL OR am."sourceReciboId" IS NOT NULL THEN 'RECIBO'
                 WHEN inv.type::text LIKE 'NOTA_CREDITO%' THEN 'NC'
                 WHEN inv.type::text LIKE 'NOTA_DEBITO%' THEN 'ND'
                 WHEN inv.id IS NOT NULL THEN 'FC'
                 WHEN am."budgetId" IS NOT NULL THEN 'BUDGET'
                 WHEN am."ordenPedidoId" IS NOT NULL THEN 'ORDEN_PEDIDO'
                 ELSE 'OTHER'
               END AS kind,
               COALESCE(inv.number, rec.number, srec.number, bu.number, opd.number) AS "docNumber"
        FROM "account_movements" am
        JOIN "current_accounts" ca ON ca.id = am."currentAccountId"
        JOIN "customers" cu ON cu.id = ca."customerId"
        LEFT JOIN "invoices" inv ON inv.id = am."invoiceId"
        LEFT JOIN "recibos" rec ON rec.id = am."reciboId"
        LEFT JOIN "recibos" srec ON srec.id = am."sourceReciboId"
        LEFT JOIN "budgets" bu ON bu.id = am."budgetId"
        LEFT JOIN "orden_pedidos" opd ON opd.id = am."ordenPedidoId"
        WHERE cu."companyId" = ${companyId}
          AND am."createdAt" >= ${from} AND am."createdAt" <= ${to}
          AND (${fiscalMode}::text IS NULL OR am."fiscalMode" = ${fiscalMode})
          AND (${movType}::text IS NULL OR am.type::text = ${movType})
        ORDER BY am."createdAt" ASC
      ` : [];

      const supplierRows = wantSuppliers ? await prisma.$queryRaw<Row[]>`
        SELECT sam.id, sam."createdAt", 'SUPPLIER' AS "entityType", s.id AS "entityId", s.name AS "entityName",
               sam.type, sam.amount::float8 AS amount, sam.balance::float8 AS balance,
               sam.currency, sam.description,
               CASE
                 WHEN sam."internalNoteId" IS NOT NULL THEN 'NOTE'
                 WHEN sam.description ILIKE 'Retenciones%' THEN 'RETENTION'
                 WHEN pi.type LIKE 'NOTA_CREDITO%' THEN 'NC'
                 WHEN pi.type LIKE 'NOTA_DEBITO%' THEN 'ND'
                 WHEN pi.id IS NOT NULL THEN 'FC'
                 WHEN sam."adjustmentId" IS NOT NULL OR sam."ordenPagoAjusteId" IS NOT NULL THEN 'ADJUSTMENT'
                 WHEN sam."ordenPagoId" IS NOT NULL THEN 'OP'
                 WHEN sam."purchaseId" IS NOT NULL THEN 'PURCHASE'
                 ELSE 'OTHER'
               END AS kind,
               COALESCE(op.number, pi.number, pu.number, inn.number) AS "docNumber"
        FROM "supplier_account_movements" sam
        JOIN "suppliers" s ON s.id = sam."supplierId"
        LEFT JOIN "orden_pagos" op ON op.id = sam."ordenPagoId"
        LEFT JOIN "purchase_invoices" pi ON pi.id = sam."purchaseInvoiceId"
        LEFT JOIN "purchases" pu ON pu.id = sam."purchaseId"
        LEFT JOIN "internal_notes" inn ON inn.id = sam."internalNoteId"
        WHERE sam."companyId" = ${companyId}
          AND sam."createdAt" >= ${from} AND sam."createdAt" <= ${to}
          AND (${fiscalMode}::text IS NULL OR sam."fiscalMode" = ${fiscalMode})
          AND (${movType}::text IS NULL OR sam.type = ${movType})
        ORDER BY sam."createdAt" ASC
      ` : [];

      const data = [...customerRows, ...supplierRows]
        .map((r) => ({ ...r, description: humanizeDescription(r.description) }))
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      // Totales por tipo de cuenta y moneda (sin mezclar monedas).
      const totals: Record<string, { entityType: string; currency: string; debit: number; credit: number; count: number }> = {};
      for (const m of data) {
        const key = `${m.entityType}|${m.currency}`;
        const t = (totals[key] ??= { entityType: m.entityType, currency: m.currency, debit: 0, credit: 0, count: 0 });
        if (m.type === 'DEBIT') t.debit = round2(t.debit + m.amount); else t.credit = round2(t.credit + m.amount);
        t.count += 1;
      }
      res.json({ status: 'success', data, totals: Object.values(totals) });
    } catch (error) { next(error); }
  }

  // ── GET /reports/cc-aging ────────────────────────────────────────
  // Deuda por antigüedad (a vencer / 0-30 / 31-60 / 61-90 / +90 días) por
  // cliente y por proveedor, basada en comprobantes impagos (open items),
  // no en el saldo acumulado de la cuenta.
  async ccAging(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      // En modo ALL `req.fiscalMode` viene undefined y el reporte tiene que
      // mostrar FORMAL + INFORMAL juntos; forzar 'FORMAL' escondía la mitad de
      // la deuda sin avisar.
      const fiscalMode = req.fiscalMode;

      // Clientes: facturas y ND de cuenta corriente con saldo pendiente.
      const customerRows = await customerAgingRows(companyId, fiscalMode);

      // Proveedores: facturas de compra pendientes (imputación por OP pagadas).
      const supplierRows = await prisma.$queryRaw<AgingRow[]>`
        SELECT pi."supplierId" AS "entityId", s.name, pi.date, pi."dueDate",
               pi.currency AS currency,
               pi.amount::float8 AS total, COALESCE(p.paid, 0)::float8 AS paid
        FROM "purchase_invoices" pi
        JOIN "suppliers" s ON s.id = pi."supplierId"
        LEFT JOIN (
          SELECT opi."purchaseInvoiceId",
                 SUM(CASE WHEN op.currency = pi2.currency THEN opi.amount ELSE opi.amount / NULLIF(op."exchangeRate", 0) END) AS paid
          FROM "orden_pago_items" opi
          JOIN "orden_pagos" op ON op.id = opi."ordenPagoId"
          JOIN "purchase_invoices" pi2 ON pi2.id = opi."purchaseInvoiceId"
          WHERE op.status = 'PAID'
          GROUP BY opi."purchaseInvoiceId"
        ) p ON p."purchaseInvoiceId" = pi.id
        WHERE pi."companyId" = ${companyId}
          AND (${fiscalMode ?? null}::text IS NULL OR pi."fiscalMode" = ${fiscalMode ?? null})
          AND pi."supplierId" IS NOT NULL
          AND pi.status IN ('PENDING', 'PARTIALLY_PAID')
          AND pi.type NOT LIKE 'NOTA_CREDITO%'
      `;

      // Los importes se publican en pesos: lo que está en dólares se convierte
      // con la cotización del día, igual que el reporte de deudores.
      const rateInfo = await exchangeRateService.getUsdRate().catch(() => null);
      const rate = rateInfo?.rate ?? null;

      res.json({
        status: 'success',
        exchangeRate: rateInfo,
        customers: bucketizeAging(customerRows, rate),
        suppliers: bucketizeAging(supplierRows, rate),
      });
    } catch (error) { next(error); }
  }

  // ── GET /reports/sales/by-product ────────────────────────────────
  async salesByProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { dateFrom, dateTo, type, status, currency, customerId } = req.query as Record<string, string>;

      const invoiceWhere: Record<string, unknown> = { companyId, ...(req.fiscalMode && { fiscalMode: req.fiscalMode }) };
      if (status) invoiceWhere.status = status;
      else invoiceWhere.status = { notIn: ['CANCELLED', 'DRAFT'] };
      if (type)       invoiceWhere.type      = type;
      if (currency)   invoiceWhere.currency  = currency;
      if (customerId) invoiceWhere.customerId = customerId;
      if (dateFrom || dateTo) {
        invoiceWhere.date = {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo   && { lte: new Date(dateTo)   }),
        };
      }

      const items = await prisma.invoiceItem.findMany({
        where: { invoice: invoiceWhere },
        include: {
          invoice: { select: { id: true, type: true, currency: true, exchangeRate: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      });

      const map = new Map<string, {
        productId: string; productName: string; productSku: string;
        invoiceIds: Set<string>; quantity: number; subtotal: number;
        taxAmount: number; total: number;
      }>();

      // Con filtro de moneda el reporte queda en esa moneda; sin filtro todo va
      // a PESOS con la cotización de cada comprobante (como el Dashboard):
      // sumar dólares y pesos en una cifra daba un número que no existe.
      const factorOf = (cur: unknown, rate: unknown) => (currency ? 1 : arsFactor(cur, rate));

      for (const item of items) {
        const isNC = (item.invoice.type as string).startsWith('NOTA_CREDITO');
        const sign = isNC ? -1 : 1;
        const fx   = factorOf(item.invoice.currency, item.invoice.exchangeRate);
        const qty  = (item.quantity as Decimal).toNumber() * sign;
        const sub  = (item.subtotal  as Decimal).toNumber() * sign * fx;
        const tax  = (item.taxAmount as Decimal).toNumber() * sign * fx;
        const tot  = (item.total     as Decimal).toNumber() * sign * fx;

        const ex = map.get(item.productId);
        if (ex) {
          ex.invoiceIds.add(item.invoice.id);
          ex.quantity += qty; ex.subtotal += sub;
          ex.taxAmount += tax; ex.total += tot;
        } else {
          map.set(item.productId, {
            productId: item.productId, productName: item.product.name,
            productSku: item.product.sku, invoiceIds: new Set([item.invoice.id]),
            quantity: qty, subtotal: sub, taxAmount: tax, total: tot,
          });
        }
      }

      // Órdenes de pedido NO convertidas también cuentan como ventas (mismo dedup que
      // el dashboard: las convertidas ya están representadas por su factura). Se omiten
      // cuando el filtro es específico de factura (type/status), porque las OP no los tienen.
      const includeOPs = !type && !status;
      if (includeOPs) {
        const opConditions: Prisma.Sql[] = [
          Prisma.sql`op."companyId" = ${companyId}`,
          Prisma.sql`op.status IN ('CONFIRMED', 'PARTIALLY_PAID', 'PAID')`,
          Prisma.sql`op."invoiceId" IS NULL`,
          Prisma.sql`opi."productId" IS NOT NULL`,
        ];
        if (req.fiscalMode) opConditions.push(Prisma.sql`op."fiscalMode" = ${req.fiscalMode}`);
        if (currency)       opConditions.push(Prisma.sql`op.currency::text = ${currency}`);
        if (customerId)     opConditions.push(Prisma.sql`op."customerId" = ${customerId}`);
        if (dateFrom)       opConditions.push(Prisma.sql`op.date >= ${new Date(dateFrom)}`);
        if (dateTo)         opConditions.push(Prisma.sql`op.date <= ${new Date(dateTo)}`);
        const opWhere = Prisma.join(opConditions, ' AND ');

        const opRows = await prisma.$queryRaw<Array<{
          ordenPedidoId: string; productId: string; productName: string; productSku: string;
          quantity: Decimal; subtotal: Decimal; taxAmount: Decimal; total: Decimal;
          currency: string; exchangeRate: Decimal;
        }>>`
          SELECT op.id AS "ordenPedidoId", opi."productId",
                 p.name AS "productName", p.sku AS "productSku",
                 opi.quantity, opi.subtotal, opi."taxAmount", opi.total,
                 op.currency::text AS currency, op."exchangeRate"
          FROM "orden_pedido_items" opi
          JOIN "orden_pedidos" op ON op.id = opi."ordenPedidoId"
          JOIN "products" p ON p.id = opi."productId"
          WHERE ${opWhere}
        `;

        for (const row of opRows) {
          const fx  = factorOf(row.currency, row.exchangeRate);
          const qty = Number(row.quantity);
          const sub = Number(row.subtotal) * fx;
          const tax = Number(row.taxAmount) * fx;
          const tot = Number(row.total) * fx;

          const ex = map.get(row.productId);
          if (ex) {
            ex.invoiceIds.add(row.ordenPedidoId);
            ex.quantity += qty; ex.subtotal += sub;
            ex.taxAmount += tax; ex.total += tot;
          } else {
            map.set(row.productId, {
              productId: row.productId, productName: row.productName,
              productSku: row.productSku, invoiceIds: new Set([row.ordenPedidoId]),
              quantity: qty, subtotal: sub, taxAmount: tax, total: tot,
            });
          }
        }
      }

      const data = Array.from(map.values())
        .map(({ invoiceIds, ...rest }) => ({
          ...rest,
          invoiceCount: invoiceIds.size,
          unitPriceAvg: rest.quantity !== 0 ? round2(rest.subtotal / rest.quantity) : 0,
          quantity: round2(rest.quantity), subtotal: round2(rest.subtotal),
          taxAmount: round2(rest.taxAmount), total: round2(rest.total),
        }))
        .sort((a, b) => b.total - a.total);

      res.json({ status: 'success', data, currency: currency || 'ARS' });
    } catch (error) { next(error); }
  }

  // ── GET /reports/purchases/by-supplier ───────────────────────────
  // Agrega desde las facturas de compra (documento de primer nivel del flujo
  // actual). La antigua tabla `purchases` quedó fuera del flujo.
  async purchasesBySupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { dateFrom, dateTo, supplierId, status } = req.query as Record<string, string>;

      const conditions: Prisma.Sql[] = [Prisma.sql`pi."companyId" = ${companyId}`];
      if (req.fiscalMode) conditions.push(Prisma.sql`pi."fiscalMode" = ${req.fiscalMode}`);
      if (supplierId)     conditions.push(Prisma.sql`pi."supplierId" = ${supplierId}`);
      if (status)         conditions.push(Prisma.sql`pi.status = ${status}`);
      const from = dateFrom ? startOfUtcDay(dateFrom) : undefined;
      const to   = dateTo ? endOfUtcDay(dateTo) : undefined;
      if (from) conditions.push(Prisma.sql`pi.date >= ${from}`);
      if (to)   conditions.push(Prisma.sql`pi.date <= ${to}`);
      const where = Prisma.join(conditions, ' AND ');

      // Una NOTA DE CRÉDITO devuelve mercadería/plata: RESTA de lo comprado.
      // Antes se sumaba como una factura más e inflaba el total del proveedor.
      // Los importes van a pesos con la cotización guardada en cada comprobante
      // (misma conversión que la ficha del proveedor): sumar dólares y pesos en
      // una sola cifra daba un número que no existe.
      const signedArs = (col: string) => Prisma.raw(
        `SUM((CASE WHEN pi.type LIKE 'NOTA_CREDITO%' THEN -1 ELSE 1 END) * ${col}` +
        ` * (CASE WHEN pi.currency = 'ARS' THEN 1 ELSE COALESCE(NULLIF(pi."exchangeRate", 0), 1) END))`
      );

      const rows = await prisma.$queryRaw<any[]>`
        SELECT s.id AS "supplierId", s.name AS "supplierName", s.cuit AS "supplierCuit",
               COUNT(pi.id)::int          AS "purchaseCount",
               COALESCE(${signedArs('pi.subtotal')}, 0)      AS "subtotal",
               COALESCE(${signedArs('pi."taxAmount"')}, 0)   AS "taxAmount",
               COALESCE(${signedArs('pi.amount')}, 0)        AS "total"
        FROM "purchase_invoices" pi
        JOIN "suppliers" s ON s.id = pi."supplierId"
        WHERE ${where}
        GROUP BY s.id, s.name, s.cuit
        ORDER BY "total" DESC
      `;

      const data = rows.map((r) => ({
        supplierId:    r.supplierId,
        supplierName:  r.supplierName,
        supplierCuit:  r.supplierCuit ?? '—',
        purchaseCount: Number(r.purchaseCount),
        subtotal:      round2(Number(r.subtotal)),
        taxAmount:     round2(Number(r.taxAmount)),
        total:         round2(Number(r.total)),
      }));

      res.json({ status: 'success', data });
    } catch (error) { next(error); }
  }

  // ── GET /reports/profitability ────────────────────────────────────
  async profitability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { rubroId, brandId } = req.query as Record<string, string>;

      const where: Record<string, unknown> = { companyId, isActive: true };
      if (rubroId) where.rubroId = rubroId;
      if (brandId)    where.brandId    = brandId;

      const products = await prisma.product.findMany({
        where,
        include: {
          rubro: { select: { name: true } },
          brand:    { select: { name: true } },
        },
      });

      const data = products
        .map((p) => {
          const cost     = (p.cost  as Decimal).toNumber();
          const price    = (p.price as Decimal).toNumber();
          const margin   = price - cost;
          const marginPct = price > 0 ? (margin / price) * 100 : 0;
          return {
            productId:  p.id,
            sku:        p.sku,
            name:       p.name,
            rubro:   (p as any).rubro?.name ?? '—',
            brand:      (p as any).brand?.name    ?? '—',
            cost:       round2(cost),
            price:      round2(price),
            margin:     round2(margin),
            marginPct:  Math.round(marginPct * 10) / 10,
          };
        })
        .sort((a, b) => b.marginPct - a.marginPct);

      res.json({ status: 'success', data });
    } catch (error) { next(error); }
  }

  // ── GET /reports/stock-valuation ─────────────────────────────────
  async stockValuation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { warehouseId, rubroId } = req.query as Record<string, string>;

      const stockWhere: Record<string, unknown> = {
        warehouse: { companyId },
        quantity:  { gt: 0 },
      };
      if (warehouseId) stockWhere.warehouseId = warehouseId;
      if (rubroId)  stockWhere.product = { rubroId };

      const stocks = await prisma.stock.findMany({
        where: stockWhere,
        include: {
          product:   { include: { rubro: { select: { name: true } } } },
          warehouse: { select: { name: true } },
        },
      });

      const data = stocks
        .map((s) => {
          const qty   = (s.quantity as Decimal).toNumber();
          const cost  = (s.product.cost as Decimal).toNumber();
          return {
            productId:   s.product.id,
            sku:         s.product.sku,
            name:        s.product.name,
            rubro:    (s.product as any).rubro?.name ?? '—',
            warehouse:   s.warehouse.name,
            quantity:    round2(qty),
            unitCost:    round2(cost),
            totalValue:  round2(qty * cost),
          };
        })
        .sort((a, b) => b.totalValue - a.totalValue);

      const totalCapital = round2(data.reduce((acc, r) => acc + r.totalValue, 0));
      res.json({ status: 'success', data, totalCapital });
    } catch (error) { next(error); }
  }

  // ── GET /reports/accounts-receivable ─────────────────────────────
  async accountsReceivable(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { currency, minBalance, asOf, from, side } = req.query as Record<string, string>;
      const min = parseFloat(minBalance || '0.01');
      const fiscalMode = req.fiscalMode;

      // Con `asOf` el reporte cambia de pregunta: en vez del saldo de hoy que
      // vive en la cuenta corriente, reconstruye cuánto se debía a esa fecha a
      // partir de los comprobantes. Sin `asOf` se mantiene el comportamiento
      // original (saldos actuales de clientes) para no romper a quien ya lo usa.
      if (asOf) {
        const cutoff = endOfDay(asOf);
        // `from` es opcional y acota el reporte a los comprobantes emitidos
        // dentro del período: sirve para ver la deuda que generó un mes/ejercicio
        // sin arrastrar el saldo viejo. Sin `from` entra todo el historial.
        const since = startOfDay(from);
        const wantSuppliers = side === 'suppliers';

        const [debts, credits, rateInfo] = await Promise.all([
          wantSuppliers ? supplierDebtAsOf(companyId, cutoff, fiscalMode, since)    : customerDebtAsOf(companyId, cutoff, fiscalMode, since),
          wantSuppliers ? supplierCreditsAsOf(companyId, cutoff, fiscalMode, since) : customerCreditsAsOf(companyId, cutoff, fiscalMode, since),
          exchangeRateService.getUsdRate().catch(() => null),
        ]);

        const rate = rateInfo?.rate ?? null;
        const debtors = aggregateDebtors(debts, credits, cutoff, rate)
          .filter((d) => d.balanceArs >= min);

        res.json({
          status: 'success',
          asOf: cutoff.toISOString(),
          from: since ? since.toISOString() : null,
          side: wantSuppliers ? 'suppliers' : 'customers',
          exchangeRate: rateInfo,
          data: debtors,
          totalBalance: round2(debtors.reduce((acc, d) => acc + d.balanceArs, 0)),
          totals: {
            notDue:  round2(debtors.reduce((a, d) => a + d.notDue, 0)),
            d0_30:   round2(debtors.reduce((a, d) => a + d.d0_30, 0)),
            d31_60:  round2(debtors.reduce((a, d) => a + d.d31_60, 0)),
            d61_90:  round2(debtors.reduce((a, d) => a + d.d61_90, 0)),
            d90plus: round2(debtors.reduce((a, d) => a + d.d90plus, 0)),
          },
        });
        return;
      }

      const accounts = await (prisma as any).currentAccount.findMany({
        where: {
          customer: { companyId },
          ...(currency && { currency: currency as any }),
          ...(fiscalMode && { fiscalMode }),
          balance: { gt: min },
        },
        include: {
          customer: { select: { id: true, name: true, taxId: true, email: true, phone: true } },
        },
        orderBy: { balance: 'desc' },
      });

      const data = accounts.map((a: any) => ({
        customerId:   a.customer.id,
        customerName: a.customer.name,
        taxId:        a.customer.taxId ?? '—',
        email:        a.customer.email ?? '—',
        phone:        a.customer.phone ?? '—',
        currency:     a.currency,
        balance:      round2((a.balance as Decimal).toNumber()),
        creditLimit:  a.creditLimit ? round2((a.creditLimit as Decimal).toNumber()) : null,
      }));

      const totalBalance = round2(data.reduce((acc: number, r: { balance: number }) => acc + r.balance, 0));
      res.json({ status: 'success', data, totalBalance });
    } catch (error) { next(error); }
  }

  // ── GET /reports/purchase-invoices ───────────────────────────────
  async purchaseInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { dateFrom, dateTo, supplierId, status, paymentMethod, dateField } = req.query as Record<string, string>;
      const fiscalMode = req.fiscalMode;

      // La factura es documento de primer nivel: filtramos/joineamos por `pi`.
      // `purchases` queda como LEFT JOIN legacy (opcional, puede no existir).
      const DATE_FIELDS: Record<string, string> = {
        imputationDate: `pi."imputationDate"`,
        dueDate:        `pi."dueDate"`,
        createdAt:      `pi."createdAt"`,
        purchaseDate:   `pi."date"`,
        date:           `pi."date"`,
      };
      const dateColumn = DATE_FIELDS[dateField] ?? DATE_FIELDS.imputationDate;

      const conditions: string[] = [`pi."companyId" = $1`];
      const params: any[] = [companyId];
      let i = 2;

      if (fiscalMode)     { conditions.push(`pi."fiscalMode" = $${i++}`);   params.push(fiscalMode); }
      if (supplierId)     { conditions.push(`pi."supplierId" = $${i++}`);   params.push(supplierId); }
      if (status)         { conditions.push(`pi.status = $${i++}`);          params.push(status); }
      if (paymentMethod)  { conditions.push(`pi."paymentMethod" = $${i++}`); params.push(paymentMethod); }
      const from = dateFrom ? startOfUtcDay(dateFrom) : undefined;
      const to   = dateTo ? endOfUtcDay(dateTo) : undefined;
      if (from)           { conditions.push(`${dateColumn} >= $${i++}`);     params.push(from); }
      if (to)             { conditions.push(`${dateColumn} <= $${i++}`);     params.push(to); }

      const where = conditions.join(' AND ');

      const rows = await prisma.$queryRawUnsafe<any[]>(`
        SELECT
          pi.id, pi.number, pi.type, pi.subtotal, pi."taxRate", pi."taxAmount", pi.amount,
          pi."dueDate", pi."imputationDate", pi."paymentMethod", pi.status, pi.notes,
          pi."createdAt", pi.date AS "invoiceDate", pi.currency, pi."exchangeRate",
          p.id AS "purchaseId", p.number AS "purchaseNumber", p.date AS "purchaseDate",
          s.id AS "supplierId", s.name AS "supplierName", s.cuit AS "supplierCuit",
          COALESCE((
            SELECT SUM(
              CASE WHEN op.currency = pi.currency THEN opi.amount ELSE opi.amount / NULLIF(op."exchangeRate", 0) END
            )
            FROM "orden_pago_items" opi
            JOIN "orden_pagos" op ON op.id = opi."ordenPagoId"
            WHERE opi."purchaseInvoiceId" = pi.id AND op.status = 'PAID'
          ), 0) AS "paidAmount"
        FROM "purchase_invoices" pi
        LEFT JOIN "purchases" p ON p.id = pi."purchaseId"
        JOIN "suppliers" s ON s.id = pi."supplierId"
        WHERE ${where}
        ORDER BY pi."imputationDate" DESC NULLS LAST, pi."createdAt" DESC
      `, ...params);

      const data = rows.map((r) => {
        const subtotal      = Number(r.subtotal ?? 0);
        const taxAmount     = Number(r.taxAmount ?? 0);
        const amount        = Number(r.amount ?? 0);
        const paid          = Math.min(Number(r.paidAmount ?? 0), amount);
        const pending       = Math.max(amount - paid, 0);
        // Las filas quedan en la moneda del comprobante; los totales, en pesos.
        const fx            = arsFactor(r.currency, r.exchangeRate);
        return {
          fx,
          id:             r.id,
          number:         r.number,
          type:           r.type,
          subtotal:       round2(subtotal),
          taxAmount:      round2(taxAmount),
          amount:         round2(amount),
          paid:           round2(paid),
          pending:        round2(pending),
          dueDate:        r.dueDate        ? r.dueDate.toISOString().substring(0, 10)        : null,
          imputationDate: r.imputationDate ? r.imputationDate.toISOString().substring(0, 10) : null,
          invoiceDate:    r.invoiceDate    ? r.invoiceDate.toISOString().substring(0, 10)    : null,
          paymentMethod:  r.paymentMethod,
          status:         r.status,
          notes:          r.notes,
          purchaseId:     r.purchaseId ?? null,
          purchaseNumber: r.purchaseNumber ?? null,
          purchaseDate:   r.purchaseDate ? r.purchaseDate.toISOString().substring(0, 10) : null,
          currency:       r.currency,
          supplierId:     r.supplierId,
          supplierName:   r.supplierName,
          supplierCuit:   r.supplierCuit ?? '—',
        };
      });

      // Totales en PESOS con la cotización de cada comprobante (sumar dólares y
      // pesos tal cual daba un número que no existe).
      const sumArs = (key: 'subtotal' | 'taxAmount' | 'amount' | 'pending' | 'paid') =>
        round2(data.reduce((a, r) => a + r[key] * r.fx, 0));
      const totals = {
        count:        data.length,
        subtotal:     sumArs('subtotal'),
        taxAmount:    sumArs('taxAmount'),
        amount:       sumArs('amount'),
        pending:      sumArs('pending'),
        paid:         sumArs('paid'),
      };

      res.json({
        status: 'success',
        data: data.map(({ fx, ...r }) => ({ ...r, exchangeRate: fx })),
        totals,
      });
    } catch (error) { next(error); }
  }

  // ── GET /reports/retentions ───────────────────────────────────────
  // Retenciones practicadas en un período (siempre al pagar, ver OrdenPagoRetencion).
  // Devuelve el detalle listo para el papel de trabajo y para el archivo de
  // importación de SICORE: por eso viaja el CUIT del proveedor, el comprobante
  // (la OP) con su importe, y los códigos ARCA de impuesto/régimen.
  async retentions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { dateFrom, dateTo, supplierId, type } = req.query as Record<string, string>;

      const conditions: Prisma.Sql[] = [
        Prisma.sql`op."companyId" = ${companyId}`,
        // Una OP anulada no practicó retención
        Prisma.sql`op.status <> 'CANCELLED'`,
      ];
      if (req.fiscalMode) conditions.push(Prisma.sql`op."fiscalMode" = ${req.fiscalMode}`);
      if (supplierId)     conditions.push(Prisma.sql`op."supplierId" = ${supplierId}`);
      if (type)           conditions.push(Prisma.sql`ret.type = ${type}`);
      const from = dateFrom ? startOfUtcDay(dateFrom) : undefined;
      const to   = dateTo ? endOfUtcDay(dateTo) : undefined;
      if (from)           conditions.push(Prisma.sql`op.date >= ${from}`);
      if (to)             conditions.push(Prisma.sql`op.date <= ${to}`);

      // Los códigos ARCA se congelan al practicar la retención. Si quedaron
      // vacíos (config incompleta en ese momento), se completan con la config
      // actual del proveedor para que la retención sea exportable sin rehacerla.
      const rows = await prisma.$queryRaw<any[]>`
        SELECT ret.id, ret.type, ret.jurisdiction, ret.base AS "baseKind", ret."baseAmount",
               ret.percentage, ret.amount, ret.certificate,
               COALESCE(ret."arcaImpuesto", cfg."arcaImpuesto") AS "arcaImpuesto",
               COALESCE(ret."arcaRegimen",  cfg."arcaRegimen")  AS "arcaRegimen",
               ret."createdAt",
               op.id AS "ordenPagoId", op.number AS "ordenPagoNumber", op.date AS "ordenPagoDate",
               op.amount AS "ordenPagoAmount", op.currency, op."exchangeRate", op.status AS "ordenPagoStatus",
               s.id AS "supplierId", s.name AS "supplierName", s.cuit AS "supplierCuit"
        FROM "orden_pago_retenciones" ret
        JOIN "orden_pagos" op ON op.id = ret."ordenPagoId"
        JOIN "suppliers" s ON s.id = op."supplierId"
        LEFT JOIN "supplier_retentions" cfg ON cfg.id = ret."supplierRetentionId"
        WHERE ${Prisma.join(conditions, ' AND ')}
        ORDER BY op.date ASC, op.number ASC
      `;

      // La retención se calcula en la moneda de la OP; el impuesto se ingresa
      // (y SICORE se informa) en PESOS: una OP en dólares se convierte con su
      // cotización. `currency`/`exchangeRate` quedan como referencia.
      const data = rows.map((r) => {
        const fx = arsFactor(r.currency, r.exchangeRate);
        return {
        id:              r.id,
        type:            r.type,
        jurisdiction:    r.jurisdiction ?? null,
        baseKind:        r.baseKind,
        baseAmount:      round2(Number(r.baseAmount ?? 0) * fx),
        percentage:      Number(r.percentage ?? 0),
        amount:          round2(Number(r.amount ?? 0) * fx),
        amountOriginal:  round2(Number(r.amount ?? 0)),
        exchangeRate:    fx,
        certificate:     r.certificate ?? null,
        arcaImpuesto:    r.arcaImpuesto ?? null,
        arcaRegimen:     r.arcaRegimen ?? null,
        date:            r.ordenPagoDate.toISOString().substring(0, 10),
        ordenPagoId:     r.ordenPagoId,
        ordenPagoNumber: r.ordenPagoNumber,
        ordenPagoAmount: round2(Number(r.ordenPagoAmount ?? 0) * fx),
        ordenPagoStatus: r.ordenPagoStatus,
        currency:        r.currency,
        supplierId:      r.supplierId,
        supplierName:    r.supplierName,
        supplierCuit:    r.supplierCuit ?? null,
        };
      });

      // Subtotales por régimen — es como se presenta e ingresa el impuesto
      const byTypeMap = new Map<string, { type: string; count: number; baseAmount: number; amount: number }>();
      for (const r of data) {
        const acc = byTypeMap.get(r.type) ?? { type: r.type, count: 0, baseAmount: 0, amount: 0 };
        acc.count      += 1;
        acc.baseAmount += r.baseAmount;
        acc.amount     += r.amount;
        byTypeMap.set(r.type, acc);
      }
      const byType = Array.from(byTypeMap.values())
        .map((t) => ({ ...t, baseAmount: round2(t.baseAmount), amount: round2(t.amount) }))
        .sort((a, b) => b.amount - a.amount);

      const totals = {
        count:      data.length,
        baseAmount: round2(data.reduce((a, r) => a + r.baseAmount, 0)),
        amount:     round2(data.reduce((a, r) => a + r.amount,     0)),
      };

      res.json({ status: 'success', data, totals, byType });
    } catch (error) { next(error); }
  }

  // ── GET /reports/cash-flow ────────────────────────────────────────
  async cashFlow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const { dateFrom, dateTo, cashRegisterId } = req.query as Record<string, string>;

      const where: Record<string, unknown> = {
        companyId, status: 'EMITTED', paymentMethod: { not: 'COMPENSACION' },
        ...(req.fiscalMode && { fiscalMode: req.fiscalMode }),
      };
      if (cashRegisterId) where.cashRegisterId = cashRegisterId;
      if (dateFrom || dateTo) {
        where.date = {
          // `recibo.date` es el instante del cobro: bordes del día argentino.
          ...(dateFrom && { gte: dayStart(dateFrom) }),
          ...(dateTo   && { lte: dayEnd(dateTo) }),
        };
      }

      const recibos = await prisma.recibo.findMany({
        where,
        include: {
          customer:     { select: { id: true, name: true } },
          cashRegister: { select: { id: true, name: true } },
        },
        orderBy: { date: 'asc' },
      });

      const METHODS: Record<string, string> = {
        CASH: 'Efectivo', BANK_TRANSFER: 'Transferencia', CHECK: 'Cheque', CARD: 'Tarjeta',
      };

      // `amount` queda en la moneda del recibo; `amountArs` (con la cotización
      // del recibo) es lo que se suma en los totales.
      const data = recibos.map((r) => ({
        id:               r.id,
        number:           r.number,
        date:             r.date.toISOString().substring(0, 10),
        customerName:     r.customer.name,
        cashRegister:     r.cashRegister?.name ?? '—',
        paymentMethod:    METHODS[r.paymentMethod] ?? r.paymentMethod,
        currency:         r.currency,
        amount:           round2((r.amount as Decimal).toNumber()),
        amountArs:        round2((r.amount as Decimal).toNumber() * arsFactor(r.currency, r.exchangeRate)),
        surchargeAmount:  r.surchargeAmount ? round2((r.surchargeAmount as Decimal).toNumber()) : 0,
        reference:        r.reference ?? '—',
      }));

      const totalAmount = round2(data.reduce((acc, r) => acc + r.amountArs, 0));
      res.json({ status: 'success', data, totalAmount });
    } catch (error) { next(error); }
  }
}
