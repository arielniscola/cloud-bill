import { Prisma } from '@prisma/client';
import { container } from 'tsyringe';
import prisma from '../database/prisma';
import { IStockRepository } from '../../domain/repositories/IWarehouseRepository';
import { IReciboRepository } from '../../domain/repositories/IReciboRepository';
import { ICurrentAccountRepository } from '../../domain/repositories/ICurrentAccountRepository';
import { resolveSaleWarehouse } from '../../shared/utils/saleWarehouse';
import { effectiveSaleCondition } from '../../shared/utils/paymentTerms';
import { AppError } from '../../shared/errors/AppError';
import { addCustomerMovement } from './customerAccountMovements';
import { lotsDeliveredByReference, type LotSpec } from '../database/repositories/stockLots';
import { invoiceTypeLabel } from '../../shared/constants/documentLabels';

/**
 * Imputación de cobros a comprobantes de VENTA.
 *
 * Lo que un recibo aplica a su factura no es solo `amount` (la plata):
 *   aplicado = amount + discountAmount (descuento cedido) − interestAmount (recargo)
 * Un recibo de COMPENSACIÓN aplica un crédito existente del cliente sin mover
 * caja ni banco: una NC (`creditInvoiceId`) o un movimiento CREDIT de la cuenta
 * corriente (`creditMovementId`: NC interna o pago a cuenta).
 *
 * Una Nota de Crédito se "consume" por devoluciones (recibos sobre la propia NC)
 * y por compensaciones que la usan. Totalmente consumida pasa a PAID y su
 * mercadería reingresa al stock (una sola vez).
 */

type Client = Prisma.TransactionClient | typeof prisma;

/** Expresión SQL de lo que un recibo aplica a su factura. */
export const RECIBO_APPLIED_SQL = Prisma.sql`(r.amount + COALESCE(r."discountAmount", 0) - COALESCE(r."interestAmount", 0))`;

/** Prefijos de descripción de movimientos generados por el sistema (no son pagos a cuenta). */
const SYSTEM_CREDIT_PREFIXES = [
  'Reversión cheque rechazado:%', 'Anulación nota interna%', 'Reversa por cancelación orden%',
  'Anulación recibo%', 'Cancelled:%', 'Descuento cedido%', 'Anulación %',
];

/** Total aplicado a una factura/ND por sus recibos vigentes. */
export async function invoiceAppliedTotal(invoiceId: string, client: Client = prisma): Promise<number> {
  const [row] = await client.$queryRaw<{ applied: number }[]>`
    SELECT COALESCE(SUM(${RECIBO_APPLIED_SQL}), 0)::float8 AS applied
    FROM "recibos" r WHERE r."invoiceId" = ${invoiceId} AND r.status = 'EMITTED'
  `;
  return Number(row?.applied ?? 0);
}

/** Lo consumido de una NC: devoluciones + compensaciones que la aplican. */
export async function creditNoteConsumed(ncId: string, client: Client = prisma): Promise<number> {
  const [row] = await client.$queryRaw<{ used: number }[]>`
    SELECT COALESCE(SUM(r.amount), 0)::float8 AS used
    FROM "recibos" r
    WHERE r.status = 'EMITTED' AND (r."invoiceId" = ${ncId} OR r."creditInvoiceId" = ${ncId})
  `;
  return Number(row?.used ?? 0);
}

/** Lo consumido de un movimiento CREDIT de la cuenta corriente (NC interna / pago a cuenta). */
export async function creditMovementConsumed(movementId: string, client: Client = prisma): Promise<number> {
  const [row] = await client.$queryRaw<{ used: number }[]>`
    SELECT COALESCE(SUM(r.amount), 0)::float8 AS used
    FROM "recibos" r WHERE r.status = 'EMITTED' AND r."creditMovementId" = ${movementId}
  `;
  return Number(row?.used ?? 0);
}

/** Saldo pendiente de cobro de una factura/ND, o pendiente de consumir de una NC. */
export async function invoicePending(invoice: { id: string; type: string; total: any }, client: Client = prisma): Promise<number> {
  const total = Number(invoice.total);
  const used = invoice.type.startsWith('NOTA_CREDITO')
    ? await creditNoteConsumed(invoice.id, client)
    : await invoiceAppliedTotal(invoice.id, client);
  return Math.round((total - used) * 100) / 100;
}

/** Bloquea la fila de la factura hasta el fin de la transacción. Devuelve su estado, o null si no existe. */
export async function lockInvoiceRow(invoiceId: string, tx: Prisma.TransactionClient): Promise<string | null> {
  const rows = await tx.$queryRaw<{ status: string }[]>`
    SELECT status::text AS status FROM "invoices" WHERE id = ${invoiceId} FOR UPDATE
  `;
  return rows[0]?.status ?? null;
}

/**
 * Toma el cerrojo de la factura dentro de la transacción del cobro y revalida,
 * ya con la fila bloqueada, que siga cobrable y que `applied` entre en lo
 * pendiente. Validar solo antes de abrir la transacción dejaba pasar dos cobros
 * simultáneos (doble clic, dos cajas): ambos leían el mismo saldo y la factura
 * terminaba con recibos por más que su total.
 */
export async function lockInvoiceForPayment(
  invoice: { id: string; type: string; total: any },
  applied: number,
  tx: Prisma.TransactionClient
): Promise<void> {
  const status = await lockInvoiceRow(invoice.id, tx);
  if (!status) throw new AppError('El comprobante ya no existe', 404);
  if (status === 'CANCELLED') throw new AppError('El comprobante fue anulado por otra operación', 409);
  if (status === 'DRAFT') throw new AppError('El comprobante todavía es un borrador', 409);

  const pending = await invoicePending(invoice, tx);
  if (pending <= 0.001) throw new AppError('El comprobante ya fue saldado por otra operación', 409);
  if (applied > pending + 0.001) {
    throw new AppError(`El monto excede el saldo pendiente (${pending.toFixed(2)}): se registró otro cobro mientras tanto`, 409);
  }
}

/**
 * Recalcula el estado de cobro de un comprobante de venta a partir de sus
 * recibos. En una NC además mueve el stock al entrar/salir de PAID.
 */
export async function recalcInvoiceStatus(invoiceId: string, client: Client, userId?: string): Promise<string | null> {
  const inv = await client.invoice.findUnique({ where: { id: invoiceId }, include: { items: true } });
  if (!inv || inv.status === 'CANCELLED' || inv.status === 'DRAFT') return inv?.status ?? null;

  const isNC = inv.type.startsWith('NOTA_CREDITO');
  const total = Number(inv.total);
  const used = isNC ? await creditNoteConsumed(inv.id, client) : await invoiceAppliedTotal(inv.id, client);
  const unpaid = (inv as any).cae ? 'AUTHORIZED' : 'ISSUED';
  const next = used >= total - 0.005 ? 'PAID' : (!isNC && used > 0.005 ? 'PARTIALLY_PAID' : unpaid);

  if (next !== inv.status) {
    await client.invoice.update({ where: { id: inv.id }, data: { status: next as any } });
  }

  // NC: la mercadería vuelve al depósito cuando la nota queda totalmente
  // consumida (devuelta o aplicada a facturas), y sale de nuevo si deja de estarlo.
  if (isNC && (next === 'PAID') !== (inv.status === 'PAID')) {
    const wh = await resolveSaleWarehouse('invoices', (inv as any).originInvoiceId ?? inv.id, (inv as any).companyId);
    if (wh) {
      const stockRepo = container.resolve<IStockRepository>('StockRepository');
      const entering = next === 'PAID';
      // Productos con lotes: la mercadería vuelve a los lotes que entregó la
      // factura de origen (lo que no alcance va a S/L). La salida inversa no
      // necesita nada: toma los lotes que esta misma NC ingresó.
      const originLots = entering && (inv as any).originInvoiceId
        ? await originLotPool((inv as any).originInvoiceId, inv.id, client)
        : null;
      for (const item of inv.items) {
        if (!item.productId) continue;
        const variantId = (item as any).variantId ?? null;
        const lots = originLots?.take(item.productId, variantId, Number(item.quantity));
        await stockRepo.addMovement({
          productId: item.productId,
          variantId,
          warehouseId: wh.id,
          type: entering ? 'RETURN' : 'ADJUSTMENT_OUT',
          quantity: Number(item.quantity),
          ...(lots?.length ? { lots } : {}),
          reason: entering ? `Devolución NC ${inv.number}` : `Anulación devolución NC ${inv.number}`,
          referenceId: inv.id,
          userId: userId ?? inv.userId,
        }, client as Prisma.TransactionClient);
      }
    }
  }
  return next;
}

/**
 * Lotes que la factura de origen entregó (por la propia factura o por sus
 * remitos), menos lo que ya devolvieron otras NC de esa misma factura.
 */
async function originLotPool(originInvoiceId: string, ncId: string, client: Client) {
  const refs = await client.$queryRaw<{ id: string }[]>`
    SELECT id FROM "remitos" WHERE "invoiceId" = ${originInvoiceId}
    UNION ALL
    SELECT id FROM "invoices"
    WHERE "originInvoiceId" = ${originInvoiceId} AND id <> ${ncId} AND type::text LIKE 'NOTA_CREDITO%'
  `;
  const delivered = await lotsDeliveredByReference(client, [originInvoiceId, ...refs.map((r) => r.id)]);
  const pool = new Map<string, { lotNumber: string; expiresAt: string | null; quantity: number }[]>();
  for (const d of delivered) {
    // Neto positivo = salió y todavía no volvió (las devoluciones de otras NC restan).
    const key = `${d.productId}|${d.variantId ?? ''}`;
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key)!.push({ lotNumber: d.lotNumber, expiresAt: d.expiresAt, quantity: d.quantity });
  }
  return {
    take(productId: string, variantId: string | null, quantity: number): LotSpec[] {
      const out: LotSpec[] = [];
      let left = quantity;
      for (const l of pool.get(`${productId}|${variantId ?? ''}`) ?? []) {
        if (left <= 0) break;
        const q = Math.min(l.quantity, left);
        if (q <= 0) continue;
        out.push({ lotNumber: l.lotNumber, expiresAt: l.expiresAt, quantity: q });
        l.quantity -= q;
        left -= q;
      }
      return out;
    },
  };
}

// ── Créditos disponibles del cliente ─────────────────────────────────────────

export interface CustomerCredit {
  source: 'INVOICE' | 'MOVEMENT';
  creditInvoiceId?: string;
  creditMovementId?: string;
  number: string;
  description: string;
  date: Date;
  currency: string;
  /** El crédito vive en la cuenta corriente (genera/consume saldo ahí). */
  inCurrentAccount: boolean;
  amount: number;
  used: number;
  balance: number;
}

/**
 * Saldo a favor del cliente que se puede aplicar a facturas: NC con remanente,
 * NC internas activas y pagos a cuenta (recibos sin comprobante, o movimientos
 * sueltos anteriores a que el pago a cuenta generara recibo).
 */
export async function getCustomerCredits(
  customerId: string,
  opts: { companyId?: string; currency?: string; fiscalMode?: string; client?: Client } = {}
): Promise<CustomerCredit[]> {
  const client = opts.client ?? prisma;
  const cur = opts.currency ?? null;
  const fm = opts.fiscalMode ?? null;

  const ncRows = await client.$queryRaw<any[]>`
    SELECT i.id, i.number, i.date, i.currency::text AS currency, i.total::float8 AS amount,
           i."saleCondition", i."paymentTerms",
           COALESCE((
             SELECT SUM(r.amount) FROM "recibos" r
             WHERE r.status = 'EMITTED' AND (r."invoiceId" = i.id OR r."creditInvoiceId" = i.id)
           ), 0)::float8 AS used
    FROM "invoices" i
    WHERE i."customerId" = ${customerId}
      AND (${opts.companyId ?? null}::text IS NULL OR i."companyId" = ${opts.companyId ?? null})
      AND i.type::text LIKE 'NOTA_CREDITO%'
      AND i.status::text NOT IN ('DRAFT', 'CANCELLED', 'PAID')
      AND (${cur}::text IS NULL OR i.currency::text = ${cur})
      AND (${fm}::text IS NULL OR i."fiscalMode" = ${fm})
    ORDER BY i.date ASC
  `;

  const notSystem = Prisma.join(SYSTEM_CREDIT_PREFIXES.map((p) => Prisma.sql`m.description NOT LIKE ${p}`), ' AND ');
  const movRows = await client.$queryRaw<any[]>`
    SELECT m.id, m.description, m."createdAt" AS date, ca.currency::text AS currency, m.amount::float8 AS amount,
           n.number AS "noteNumber", r.number AS "reciboNumber",
           COALESCE((
             SELECT SUM(rc.amount) FROM "recibos" rc WHERE rc.status = 'EMITTED' AND rc."creditMovementId" = m.id
           ), 0)::float8 AS used
    FROM "account_movements" m
    JOIN "current_accounts" ca ON ca.id = m."currentAccountId"
    LEFT JOIN "internal_notes" n ON n.id = m."internalNoteId"
    LEFT JOIN "recibos" r ON r.id = m."reciboId"
    WHERE ca."customerId" = ${customerId}
      AND m.type = 'CREDIT'
      AND (${cur}::text IS NULL OR ca.currency::text = ${cur})
      AND (${fm}::text IS NULL OR m."fiscalMode" = ${fm})
      AND m."sourceReciboId" IS NULL
      AND (
        -- NC interna activa
        (n.id IS NOT NULL AND n.type = 'CREDIT' AND n.status = 'ACTIVE')
        -- pago a cuenta con recibo
        OR (r.id IS NOT NULL AND r.status = 'EMITTED' AND r."invoiceId" IS NULL AND r."budgetId" IS NULL
            AND r."ordenPedidoId" IS NULL AND r."paymentMethod" <> 'COMPENSACION')
        -- pago a cuenta anterior (movimiento suelto)
        OR (m."internalNoteId" IS NULL AND m."reciboId" IS NULL AND m."invoiceId" IS NULL
            AND m."ordenPedidoId" IS NULL AND m."budgetId" IS NULL AND ${notSystem})
      )
    ORDER BY m."createdAt" ASC
  `;

  const round = (n: number) => Math.round(n * 100) / 100;
  const credits: CustomerCredit[] = [
    ...ncRows.map((r) => ({
      source: 'INVOICE' as const, creditInvoiceId: r.id, number: r.number, description: `Nota de crédito ${r.number}`,
      date: r.date, currency: r.currency,
      inCurrentAccount: effectiveSaleCondition(r.saleCondition, r.paymentTerms) === 'CUENTA_CORRIENTE',
      amount: Number(r.amount), used: Number(r.used), balance: round(Number(r.amount) - Number(r.used)),
    })),
    ...movRows.map((r) => ({
      source: 'MOVEMENT' as const, creditMovementId: r.id,
      number: r.noteNumber ?? r.reciboNumber ?? 'Pago a cuenta',
      description: r.description, date: r.date, currency: r.currency, inCurrentAccount: true,
      amount: Number(r.amount), used: Number(r.used), balance: round(Number(r.amount) - Number(r.used)),
    })),
  ];
  return credits.filter((c) => c.balance > 0.005);
}

/** Busca un crédito puntual del cliente y valida que alcance para `amount`. */
export async function requireCustomerCredit(
  customerId: string,
  ref: { creditInvoiceId?: string | null; creditMovementId?: string | null },
  amount: number,
  opts: { companyId?: string; currency?: string; client?: Client }
): Promise<CustomerCredit> {
  const credits = await getCustomerCredits(customerId, opts);
  const found = credits.find((c) =>
    ref.creditInvoiceId ? c.creditInvoiceId === ref.creditInvoiceId : c.creditMovementId === ref.creditMovementId
  );
  if (!found) throw new AppError('El saldo a favor elegido no está disponible para este cliente', 400);
  if (amount > found.balance + 0.005) {
    throw new AppError(`El monto supera el saldo disponible de ${found.number} (${found.balance.toFixed(2)})`, 400);
  }
  return found;
}

/**
 * Aplica una NC a su factura de origen al emitirse: genera un recibo de
 * compensación por lo que la factura todavía tenía pendiente. Si la factura ya
 * estaba cobrada, la NC queda con saldo para devolver o aplicar a otra factura.
 */
export async function applyCreditNoteToOrigin(
  nc: { id: string; number: string; type: string; total: any; currency: string; customerId: string; originInvoiceId?: string | null; fiscalMode?: string | null },
  ctx: { userId: string; companyId: string },
  tx: Prisma.TransactionClient
): Promise<void> {
  if (!nc.type.startsWith('NOTA_CREDITO') || !nc.originInvoiceId) return;
  const origin = await tx.invoice.findUnique({ where: { id: nc.originInvoiceId } });
  if (!origin || ['DRAFT', 'CANCELLED', 'PAID'].includes(origin.status)) return;
  if (origin.currency !== nc.currency || origin.customerId !== nc.customerId) return;

  const pending = await invoicePending(origin, tx);
  const available = Number(nc.total) - await creditNoteConsumed(nc.id, tx);
  const amount = Math.round(Math.min(pending, available) * 100) / 100;
  if (amount <= 0.005) return;

  // Si una vive en cuenta corriente y la otra no, el saldo tiene que acompañar.
  const originCC = effectiveSaleCondition((origin as any).saleCondition, (origin as any).paymentTerms) === 'CUENTA_CORRIENTE';
  const ncCC = effectiveSaleCondition((nc as any).saleCondition, (nc as any).paymentTerms) === 'CUENTA_CORRIENTE';

  await createCompensationRecibo({
    invoice: origin as any,
    amount,
    creditInvoiceId: nc.id,
    sourceInCurrentAccount: ncCC,
    invoiceInCurrentAccount: originCC,
    notes: `Aplicación automática de ${nc.number}`,
    userId: ctx.userId,
    companyId: ctx.companyId,
  }, tx);
  await recalcInvoiceStatus(nc.id, tx, ctx.userId);
}

/**
 * Recibo de compensación: aplica un crédito del cliente a una factura. No mueve
 * caja ni banco. Solo toca la cuenta corriente cuando el crédito y la factura
 * no están los dos en ella (p.ej. NC interna aplicada a una factura de contado).
 */
export async function createCompensationRecibo(
  p: {
    invoice: { id: string; number: string; type: string; customerId: string; currency: string; fiscalMode?: string | null };
    amount: number;
    creditInvoiceId?: string | null;
    creditMovementId?: string | null;
    sourceInCurrentAccount: boolean;
    invoiceInCurrentAccount: boolean;
    notes?: string | null;
    userId: string;
    companyId: string;
  },
  tx: Prisma.TransactionClient
): Promise<any> {
  const reciboRepo = container.resolve<IReciboRepository>('ReciboRepository');
  const fiscalMode = (p.invoice.fiscalMode ?? 'FORMAL') as 'FORMAL' | 'INFORMAL';
  const recibo = await reciboRepo.create({
    invoiceId: p.invoice.id,
    customerId: p.invoice.customerId,
    userId: p.userId,
    cashRegisterId: null,
    amount: p.amount,
    currency: p.invoice.currency,
    paymentMethod: 'COMPENSACION',
    notes: p.notes ?? null,
    companyId: p.companyId,
    fiscalMode,
  } as any, tx);
  await tx.$executeRaw`
    UPDATE "recibos" SET "creditInvoiceId" = ${p.creditInvoiceId ?? null}, "creditMovementId" = ${p.creditMovementId ?? null}
    WHERE id = ${recibo.id}
  `;

  if (p.sourceInCurrentAccount !== p.invoiceInCurrentAccount) {
    await addCustomerMovement({
      customerId: p.invoice.customerId,
      currency: p.invoice.currency,
      fiscalMode,
      // Factura en CC + crédito afuera → baja la deuda. Factura afuera + crédito
      // en CC → el crédito se consume.
      type: p.invoiceInCurrentAccount ? 'CREDIT' : 'DEBIT',
      amount: p.amount,
      description: `Compensación ${recibo.number} - ${invoiceTypeLabel(p.invoice.type)} ${p.invoice.number}`,
      invoiceId: p.invoice.id,
      reciboId: recibo.id,
    }, tx);
  }

  await recalcInvoiceStatus(p.invoice.id, tx, p.userId);
  return recibo;
}

/**
 * Anula un recibo de compensación (o cualquiera cuyo movimiento de cuenta
 * corriente se revierta igual): revierte sus movimientos y lo marca CANCELLED.
 * No recalcula estados: lo hace el llamador.
 */
export async function reverseReciboMovements(recibo: { id: string; number: string }, tx: Prisma.TransactionClient): Promise<void> {
  const caRepo = container.resolve<ICurrentAccountRepository>('CurrentAccountRepository');
  // Movimiento principal (reciboId) + accesorios (descuento cedido / recargo).
  const movements = await tx.$queryRaw<{ id: string; currentAccountId: string; type: string; amount: any; invoiceId: string | null; cashRegisterId: string | null }[]>`
    SELECT id, "currentAccountId", type::text AS type, amount, "invoiceId", "cashRegisterId"
    FROM "account_movements" WHERE "reciboId" = ${recibo.id} OR "sourceReciboId" = ${recibo.id}
  `;
  for (const m of movements) {
    await caRepo.addMovement({
      currentAccountId: m.currentAccountId,
      type: m.type === 'CREDIT' ? 'DEBIT' : 'CREDIT',
      amount: Number(m.amount),
      description: `Anulación recibo ${recibo.number}`,
      invoiceId: m.invoiceId ?? undefined,
      cashRegisterId: m.cashRegisterId ?? undefined,
    }, tx);
  }
}

/** Al anular una NC se deshacen las compensaciones que la aplicaban a facturas. */
export async function cancelCompensationsFromCreditNote(ncId: string, tx: Prisma.TransactionClient, userId?: string): Promise<void> {
  const comps = await tx.$queryRaw<{ id: string; number: string; invoiceId: string | null }[]>`
    SELECT id, number, "invoiceId" FROM "recibos" WHERE "creditInvoiceId" = ${ncId} AND status = 'EMITTED'
  `;
  for (const r of comps) {
    await reverseReciboMovements(r, tx);
    await tx.$executeRaw`UPDATE "recibos" SET status = 'CANCELLED', "updatedAt" = NOW() WHERE id = ${r.id}`;
    if (r.invoiceId) await recalcInvoiceStatus(r.invoiceId, tx, userId);
  }
  if (comps.length > 0) await recalcInvoiceStatus(ncId, tx, userId);
}

// ── Imputaciones (recibos de compensación): listado y eliminación ────────────

export interface CustomerImputation {
  id: string;
  number: string;
  createdAt: Date;
  amount: number;
  discountAmount: number;
  interestAmount: number;
  currency: string;
  notes: string | null;
  userName: string | null;
  invoice: { id: string; number: string; type: string } | null;
  credit: { kind: 'INVOICE' | 'MOVEMENT'; id: string; number: string; description: string | null } | null;
}

/** Imputaciones vigentes del cliente: cada recibo de compensación emitido. */
export async function listCustomerImputations(
  customerId: string,
  companyId: string,
  fiscalMode?: string,
): Promise<CustomerImputation[]> {
  // Sin modo (vista "Ambos") se listan todas; con modo, solo las de ese modo.
  const modeFilter = fiscalMode ? Prisma.sql`AND r."fiscalMode" = ${fiscalMode}` : Prisma.empty;
  const rows = await prisma.$queryRaw<any[]>`
    SELECT r.id, r.number, r."createdAt", r.amount, r."discountAmount", r."interestAmount", r.currency, r.notes,
           u.name AS "userName",
           i.id AS "invoiceId", i.number AS "invoiceNumber", i.type::text AS "invoiceType",
           r."creditInvoiceId", nc.number AS "creditInvoiceNumber",
           r."creditMovementId", cm.description AS "creditMovementDescription",
           COALESCE(cmr.number, cmn.number) AS "creditMovementNumber"
    FROM "recibos" r
    LEFT JOIN "users" u ON u.id = r."userId"
    LEFT JOIN "invoices" i ON i.id = r."invoiceId"
    LEFT JOIN "invoices" nc ON nc.id = r."creditInvoiceId"
    LEFT JOIN "account_movements" cm ON cm.id = r."creditMovementId"
    LEFT JOIN "recibos" cmr ON cmr.id = cm."reciboId"
    LEFT JOIN "internal_notes" cmn ON cmn.id = cm."internalNoteId"
    WHERE r."customerId" = ${customerId} AND r."companyId" = ${companyId}
      AND r.status = 'EMITTED' AND r."paymentMethod"::text = 'COMPENSACION'
      ${modeFilter}
    ORDER BY r."createdAt" DESC
  `;
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    createdAt: r.createdAt,
    amount: Number(r.amount),
    discountAmount: Number(r.discountAmount ?? 0),
    interestAmount: Number(r.interestAmount ?? 0),
    currency: r.currency,
    notes: r.notes,
    userName: r.userName,
    invoice: r.invoiceId ? { id: r.invoiceId, number: r.invoiceNumber, type: r.invoiceType } : null,
    credit: r.creditInvoiceId
      ? { kind: 'INVOICE', id: r.creditInvoiceId, number: r.creditInvoiceNumber ?? '—', description: null }
      : r.creditMovementId
        ? { kind: 'MOVEMENT', id: r.creditMovementId, number: r.creditMovementNumber ?? 'Pago a cuenta', description: r.creditMovementDescription }
        : null,
  }));
}

/**
 * Elimina una imputación de cliente (recibo de compensación) como si nunca se
 * hubiera hecho: borra sus movimientos de cuenta corriente (devolviendo el
 * saldo de la cuenta y corrigiendo el saldo corrido de los movimientos
 * posteriores), borra el recibo y recalcula la factura y la NC aplicada (si la
 * NC deja de estar consumida, su mercadería vuelve a salir del depósito).
 */
export async function deleteCustomerImputation(
  reciboId: string,
  ctx: { customerId: string; companyId: string; userId: string; fiscalMode?: string },
): Promise<{ number: string; invoiceId: string | null; creditInvoiceId: string | null }> {
  return prisma.$transaction(async (tx) => {
    type Row = { id: string; number: string; status: string; paymentMethod: string; invoiceId: string | null; creditInvoiceId: string | null; fiscalMode: string };
    const readRecibo = async (lock: boolean) => {
      const [row] = await tx.$queryRaw<Row[]>`
        SELECT id, number, status::text AS status, "paymentMethod"::text AS "paymentMethod", "invoiceId", "creditInvoiceId", "fiscalMode"
        FROM "recibos"
        WHERE id = ${reciboId} AND "customerId" = ${ctx.customerId} AND "companyId" = ${ctx.companyId}
        ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}
      `;
      return row;
    };

    // Mismo orden de cerrojos que el cobro (factura → recibo → cuenta
    // corriente): primero se lee el recibo sin bloquear para saber la factura,
    // se bloquea la factura y recién después el recibo. Al revés, un cobro
    // simultáneo sobre la misma factura terminaba en deadlock.
    const peek = await readRecibo(false);
    if (!peek) throw new AppError('Imputación no encontrada', 404);
    if (peek.invoiceId) await lockInvoiceRow(peek.invoiceId, tx);

    const r = await readRecibo(true);
    if (!r) throw new AppError('Imputación no encontrada', 404);
    if (ctx.fiscalMode && r.fiscalMode !== ctx.fiscalMode) throw new AppError('Imputación no encontrada', 404);
    if (r.paymentMethod !== 'COMPENSACION') throw new AppError('Solo se pueden eliminar imputaciones (recibos de compensación)', 400);
    if (r.status !== 'EMITTED') throw new AppError('La imputación no está vigente', 400);

    const movements = await tx.$queryRaw<{ id: string; currentAccountId: string; type: string; amount: any; createdAt: Date }[]>`
      SELECT id, "currentAccountId", type::text AS type, amount, "createdAt"
      FROM "account_movements" WHERE "reciboId" = ${r.id} OR "sourceReciboId" = ${r.id}
    `;
    // Si algún movimiento de esta imputación se usó a su vez como saldo a favor,
    // primero hay que eliminar la imputación que lo consume.
    if (movements.length > 0) {
      const [used] = await tx.$queryRaw<{ number: string }[]>`
        SELECT number FROM "recibos"
        WHERE status = 'EMITTED' AND "creditMovementId" IN (${Prisma.join(movements.map((m) => m.id))})
        LIMIT 1
      `;
      if (used) throw new AppError(`Esta imputación generó un saldo que se usó en ${used.number}: eliminá esa primero`, 400);
    }

    for (const m of movements) {
      const signed = m.type === 'DEBIT' ? Number(m.amount) : -Number(m.amount);
      await tx.$queryRaw`SELECT id FROM "current_accounts" WHERE id = ${m.currentAccountId} FOR UPDATE`;
      await tx.$executeRaw`
        UPDATE "current_accounts" SET balance = balance - ${signed}, "updatedAt" = NOW() WHERE id = ${m.currentAccountId}
      `;
      // Saldo corrido del extracto: los movimientos posteriores ya no lo incluyen.
      await tx.$executeRaw`
        UPDATE "account_movements" SET balance = balance - ${signed}
        WHERE "currentAccountId" = ${m.currentAccountId}
          AND ("createdAt", id) > (${m.createdAt}, ${m.id})
      `;
      await tx.$executeRaw`DELETE FROM "account_movements" WHERE id = ${m.id}`;
    }

    await tx.$executeRaw`DELETE FROM "recibos" WHERE id = ${r.id}`;

    if (r.invoiceId) await recalcInvoiceStatus(r.invoiceId, tx, ctx.userId);
    if (r.creditInvoiceId) await recalcInvoiceStatus(r.creditInvoiceId, tx, ctx.userId);

    return { number: r.number, invoiceId: r.invoiceId, creditInvoiceId: r.creditInvoiceId };
  }, { timeout: 30000 });
}
