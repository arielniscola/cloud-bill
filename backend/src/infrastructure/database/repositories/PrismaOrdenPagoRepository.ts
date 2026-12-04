import { injectable, container } from 'tsyringe';
import { startOfDay, endOfDay } from '../../../shared/utils/dateRange';
import { round2 } from '../../../shared/utils/money';
import { Prisma } from '@prisma/client';
import { IOrdenPagoRepository, OrdenPagoFilters, OrdenPagoSummary } from '../../../domain/repositories/IOrdenPagoRepository';
import { IChequeRepository } from '../../../domain/repositories/IChequeRepository';
import { OrdenPago, OrdenPagoWithRelations, CreateOrdenPagoInput, OrdenPagoCheque, OrdenPagoAjuste, OrdenPagoRetencion, CreateOrdenPagoRetencionInput, OrdenPagoPaymentLine } from '../../../domain/entities/OrdenPago';
import { AppError } from '../../../shared/errors/AppError';
import { SupplierAccountMovement, CreateSupplierMovementInput, SupplierMovementFilters } from '../../../domain/entities/SupplierAccountMovement';
import { OpenDebitItem, OpenCreditItem, CreateSupplierCcAdjustmentInput, SupplierCcAdjustment } from '../../../domain/entities/SupplierCcAdjustment';
import { PaginationParams, PaginatedResult } from '../../../shared/types';
import prisma from '../prisma';
import { attachSupplierExtra } from '../partyExtras';
import { randomUUID } from 'crypto';
import { allocateDocumentNumber } from '../DocumentSequence';

// Código de impuesto de SICORE por tipo de retención. IIBB es provincial
// (SIRCAR/ARBA/AGIP) y no se declara en SICORE, por eso no tiene código.
const ARCA_IMPUESTO_BY_TYPE: Record<string, string> = {
  GANANCIAS: '217',
  IVA:       '767',
};

// Forma de pago ya normalizada, antes de insertarla en orden_pago_payments.
type PaymentLineDraft = {
  method: string; amount: number; cashRegisterId?: string | null;
  bankAccountId?: string | null; bank?: string | null; reference?: string | null;
};

type RawOrdenPago = {
  id: string; number: string; supplierId: string; userId: string;
  cashRegisterId: string | null; companyId: string; date: Date;
  amount: any; currency: string; exchangeRate: any;
  paymentMethod: string; reference: string | null; bank: string | null;
  checkDueDate: Date | null; notes: string | null; status: string;
  retentionAmount: any;
  fiscalMode?: string | null;
  createdAt: Date; updatedAt: Date;
  supplierName?: string; supplierCuit?: string | null;
  userName?: string;
  cashRegisterName?: string | null;
};

type RawItem = {
  id: string; ordenPagoId: string; purchaseId: string | null; purchaseInvoiceId: string | null; amount: any;
  purchaseNumber?: string; purchaseTotal?: any; purchasePaidAmount?: any; purchaseDate?: Date;
  invoiceNumber?: string; invoiceType?: string; invoiceAmount?: any; invoiceStatus?: string; invoiceCurrency?: string; invoiceDate?: Date | null; invoiceFiscalMode?: string | null;
};

type RawMovement = {
  id: string; supplierId: string; ordenPagoId: string | null; purchaseId: string | null;
  type: string; amount: any; currency: string; balance: any;
  description: string | null; companyId: string; fiscalMode?: string | null;
  createdAt: Date; updatedAt: Date;
};

function mapOrdenPago(row: RawOrdenPago, items: RawItem[]): OrdenPagoWithRelations {
  return {
    id: row.id,
    number: row.number,
    supplierId: row.supplierId,
    userId: row.userId,
    cashRegisterId: row.cashRegisterId,
    companyId: row.companyId,
    date: row.date,
    amount: row.amount,
    currency: row.currency as any,
    exchangeRate: row.exchangeRate,
    paymentMethod: row.paymentMethod as any,
    reference: row.reference,
    bank: row.bank,
    checkDueDate: row.checkDueDate,
    notes: row.notes,
    status: row.status as any,
    retentionAmount: row.retentionAmount ?? (0 as any),
    // Sin esto, débitos bancarios y movimientos del pago salían siempre FORMAL.
    fiscalMode: row.fiscalMode ?? 'FORMAL',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    supplier: row.supplierName
      ? { id: row.supplierId, name: row.supplierName, cuit: row.supplierCuit ?? null }
      : undefined,
    user: row.userName ? { id: row.userId, name: row.userName } : undefined,
    cashRegister: row.cashRegisterName
      ? { id: row.cashRegisterId!, name: row.cashRegisterName }
      : null,
    items: items.map((i) => ({
      id: i.id,
      ordenPagoId: i.ordenPagoId,
      purchaseId: i.purchaseId,
      purchaseInvoiceId: i.purchaseInvoiceId ?? null,
      amount: i.amount,
      purchase: i.purchaseNumber
        ? { id: i.purchaseId!, number: i.purchaseNumber, total: i.purchaseTotal, paidAmount: i.purchasePaidAmount, date: i.purchaseDate! }
        : undefined,
      invoice: i.invoiceNumber
        ? { id: i.purchaseInvoiceId!, number: i.invoiceNumber, type: i.invoiceType!, amount: i.invoiceAmount, status: i.invoiceStatus!, currency: i.invoiceCurrency ?? 'ARS', date: i.invoiceDate ?? null, fiscalMode: i.invoiceFiscalMode ?? null }
        : undefined,
    })),
  };
}

/**
 * Condiciones comunes al listado y a los totales. `skipStatus` deja afuera el
 * filtro de estado: los totales y los contadores de las pestañas describen el
 * período completo, así que elegir una pestaña no debe vaciarlos.
 */
function buildOrdenPagoWhere(filters: OrdenPagoFilters, skipStatus = false): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`1=1`];
  if (filters.companyId)     conditions.push(Prisma.sql`op."companyId" = ${filters.companyId}`);
  if (filters.fiscalMode)    conditions.push(Prisma.sql`op."fiscalMode" = ${filters.fiscalMode}`);
  if (filters.supplierId)    conditions.push(Prisma.sql`op."supplierId" = ${filters.supplierId}`);
  if (filters.status && !skipStatus) conditions.push(Prisma.sql`op.status = ${filters.status}`);
  // Anuladas fuera del listado (no de los totales: por eso viaja con skipStatus).
  if (filters.excludeCancelled && !skipStatus) conditions.push(Prisma.sql`op.status <> 'CANCELLED'`);
  // Por método: la OP de ese método o una MIXTA que lo incluya en sus formas de pago.
  if (filters.paymentMethod) conditions.push(Prisma.sql`(op."paymentMethod" = ${filters.paymentMethod} OR EXISTS (
    SELECT 1 FROM "orden_pago_payments" opp WHERE opp."ordenPagoId" = op.id AND opp.method = ${filters.paymentMethod}
  ))`);
  if (filters.currency)      conditions.push(Prisma.sql`op.currency = ${filters.currency}`);
  if (filters.dateFrom)      conditions.push(Prisma.sql`op.date >= ${filters.dateFrom}`);
  if (filters.dateTo)        conditions.push(Prisma.sql`op.date <= ${filters.dateTo}`);
  if (filters.onlyRetentions) conditions.push(Prisma.sql`COALESCE(op."retentionAmount", 0) > 0`);
  if (filters.onlyOnAccount) {
    conditions.push(Prisma.sql`NOT EXISTS (SELECT 1 FROM "orden_pago_items" opi WHERE opi."ordenPagoId" = op.id)`);
  }
  if (filters.search) {
    const like = `%${filters.search}%`;
    conditions.push(Prisma.sql`(op.number ILIKE ${like} OR s.name ILIKE ${like})`);
  }
  return Prisma.join(conditions, ' AND ');
}

const ITEMS_SELECT = Prisma.sql`
  SELECT opi.*,
    p.number AS "purchaseNumber", p.total AS "purchaseTotal",
    p."paidAmount" AS "purchasePaidAmount", p.date AS "purchaseDate",
    pi.number AS "invoiceNumber", pi.type AS "invoiceType",
    pi.amount AS "invoiceAmount", pi.status AS "invoiceStatus", pi.currency AS "invoiceCurrency",
    pi.date AS "invoiceDate", pi."fiscalMode" AS "invoiceFiscalMode"
  FROM "orden_pago_items" opi
  LEFT JOIN "purchases" p ON p.id = opi."purchaseId"
  LEFT JOIN "purchase_invoices" pi ON pi.id = opi."purchaseInvoiceId"
`;

/** Los cheques de cobranzas (recibos) viajan como "recibo:<id>"; el resto son ids de `cheques`. */
function splitCarteraIds(ids: string[]): { chequeIds: string[]; reciboIds: string[] } {
  const reciboIds = ids.filter((i) => i.startsWith('recibo:')).map((i) => i.slice(7));
  return { chequeIds: ids.filter((i) => !i.startsWith('recibo:')), reciboIds };
}

@injectable()
export class PrismaOrdenPagoRepository implements IOrdenPagoRepository {

  async getNextNumber(companyId: string, tx?: Prisma.TransactionClient): Promise<string> {
    return allocateDocumentNumber('ORDEN_PAGO', companyId, { tx });
  }

  async findById(id: string, companyId?: string): Promise<OrdenPagoWithRelations | null> {
    const companyFilter = companyId ? Prisma.sql`AND op."companyId" = ${companyId}` : Prisma.empty;
    const rows = await prisma.$queryRaw<RawOrdenPago[]>`
      SELECT op.*,
        s.name AS "supplierName", s.cuit AS "supplierCuit",
        u.name AS "userName",
        cr.name AS "cashRegisterName"
      FROM "orden_pagos" op
      LEFT JOIN "suppliers" s ON s.id = op."supplierId"
      LEFT JOIN "users" u ON u.id = op."userId"
      LEFT JOIN "cash_registers" cr ON cr.id = op."cashRegisterId"
      WHERE op.id = ${id} ${companyFilter}
    `;
    if (!rows[0]) return null;

    const items = await prisma.$queryRaw<RawItem[]>`
      ${ITEMS_SELECT}
      WHERE opi."ordenPagoId" = ${id}
    `;

    const chequeRows = await prisma.$queryRaw<{
      id: string; number: string; type: string; checkNumber: string | null;
      bank: string | null; amount: any; dueDate: Date | null; status: string;
    }[]>`
      SELECT id, number, type, "checkNumber", bank, amount, "dueDate", status
      FROM "cheques" WHERE "ordenPagoId" = ${id}
      ORDER BY "createdAt" ASC
    `;
    const cheques: OrdenPagoCheque[] = chequeRows.map((c) => ({
      id: c.id, number: c.number, type: c.type, checkNumber: c.checkNumber,
      bank: c.bank, amount: c.amount, dueDate: c.dueDate, status: c.status,
    }));

    const ajusteRows = await prisma.$queryRaw<{
      id: string; ordenPagoId: string; accountId: string | null; accountCode: string | null;
      description: string; type: string; amount: any;
    }[]>`
      SELECT id, "ordenPagoId", "accountId", "accountCode", description, type, amount
      FROM "orden_pago_ajustes" WHERE "ordenPagoId" = ${id}
      ORDER BY "createdAt" ASC
    `;
    const ajustes: OrdenPagoAjuste[] = ajusteRows.map((a) => ({
      id: a.id, ordenPagoId: a.ordenPagoId, accountId: a.accountId, accountCode: a.accountCode,
      description: a.description, type: a.type as any, amount: a.amount,
    }));

    const retencionRows = await prisma.$queryRaw<{
      id: string; ordenPagoId: string; supplierRetentionId: string | null;
      type: string; jurisdiction: string | null; base: string;
      baseAmount: any; percentage: any; amount: any;
      arcaImpuesto: string | null; arcaRegimen: string | null;
      certificate: string | null; notes: string | null;
    }[]>`
      SELECT id, "ordenPagoId", "supplierRetentionId", type, jurisdiction, base,
             "baseAmount", percentage, amount, "arcaImpuesto", "arcaRegimen", certificate, notes
      FROM "orden_pago_retenciones" WHERE "ordenPagoId" = ${id}
      ORDER BY "createdAt" ASC
    `;
    const retenciones: OrdenPagoRetencion[] = retencionRows.map((r) => ({
      id: r.id, ordenPagoId: r.ordenPagoId, supplierRetentionId: r.supplierRetentionId,
      type: r.type, jurisdiction: r.jurisdiction, base: r.base as any,
      baseAmount: r.baseAmount, percentage: r.percentage, amount: r.amount,
      arcaImpuesto: r.arcaImpuesto, arcaRegimen: r.arcaRegimen,
      certificate: r.certificate, notes: r.notes,
    }));

    const paymentRows = await prisma.$queryRaw<{
      id: string; ordenPagoId: string; method: string; amount: any; cashRegisterId: string | null;
      cashRegisterName: string | null; bankAccountId: string | null; bankAccountName: string | null;
      bank: string | null; reference: string | null;
    }[]>`
      SELECT p.id, p."ordenPagoId", p.method, p.amount, p."cashRegisterId", cr.name AS "cashRegisterName",
             p."bankAccountId", ba.name AS "bankAccountName", p.bank, p.reference
      FROM "orden_pago_payments" p
      LEFT JOIN "cash_registers" cr ON cr.id = p."cashRegisterId"
      LEFT JOIN "bank_accounts" ba ON ba.id = p."bankAccountId"
      WHERE p."ordenPagoId" = ${id}
      ORDER BY p."createdAt" ASC, p.method ASC
    `;
    const payments: OrdenPagoPaymentLine[] = paymentRows.map((p) => ({
      id: p.id, ordenPagoId: p.ordenPagoId, method: p.method, amount: p.amount,
      cashRegisterId: p.cashRegisterId, cashRegisterName: p.cashRegisterName,
      bankAccountId: p.bankAccountId, bankAccountName: p.bankAccountName, bank: p.bank, reference: p.reference,
    }));

    const op = { ...mapOrdenPago(rows[0], items), cheques, ajustes, retenciones, payments };
    // Datos completos del proveedor para la impresión de la orden.
    if (op.supplier) {
      const [sup] = await prisma.$queryRaw<{
        address: string | null; city: string | null; phone: string | null; email: string | null; taxCondition: string;
      }[]>`SELECT address, city, phone, email, "taxCondition" FROM "suppliers" WHERE id = ${op.supplierId}`;
      op.supplier = await attachSupplierExtra({ ...op.supplier, ...(sup ?? {}) } as any);
    }
    // Excedente pagado por encima de las facturas: no tiene columna propia, se
    // deriva del total. Se expone para que el detalle pueda mostrarlo.
    return { ...op, onAccountAmount: this.onAccountAmountOf(op) };
  }

  async findAll(
    pagination: PaginationParams,
    filters: OrdenPagoFilters = {}
  ): Promise<PaginatedResult<OrdenPagoWithRelations>> {
    const { page = 1, limit = 20 } = pagination;
    const offset = (page - 1) * limit;

    const where = buildOrdenPagoWhere(filters);

    const [countRows, rows] = await Promise.all([
      prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*) as count
        FROM "orden_pagos" op
        LEFT JOIN "suppliers" s ON s.id = op."supplierId"
        WHERE ${where}
      `,
      prisma.$queryRaw<RawOrdenPago[]>`
        SELECT op.*,
          s.name AS "supplierName", s.cuit AS "supplierCuit",
          u.name AS "userName",
          cr.name AS "cashRegisterName"
        FROM "orden_pagos" op
        LEFT JOIN "suppliers" s ON s.id = op."supplierId"
        LEFT JOIN "users" u ON u.id = op."userId"
        LEFT JOIN "cash_registers" cr ON cr.id = op."cashRegisterId"
        WHERE ${where}
        ORDER BY op."createdAt" DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
    ]);

    const total = Number(countRows[0]?.count ?? 0);

    const ids = rows.map((r) => r.id);
    let allItems: RawItem[] = [];
    if (ids.length > 0) {
      allItems = await prisma.$queryRaw<RawItem[]>`
        ${ITEMS_SELECT}
        WHERE opi."ordenPagoId" IN (${Prisma.join(ids)})
      `;
    }

    const data = rows.map((row) =>
      mapOrdenPago(row, allItems.filter((i) => i.ordenPagoId === row.id))
    );

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getSummary(filters: OrdenPagoFilters = {}): Promise<OrdenPagoSummary> {
    const where = buildOrdenPagoWhere(filters, true);

    // A ARS con la cotización de la propia orden, PERO solo si la orden no está
    // ya en pesos: una OP que paga facturas en USD se liquida en ARS y aun así
    // lleva `exchangeRate` cargado (lo usa para convertir los ítems). Aplicarlo
    // ahí multiplicaba el total por la cotización.
    const toArs = Prisma.sql`CASE WHEN op.currency = 'ARS' THEN 1 ELSE COALESCE(NULLIF(op."exchangeRate", 0), 1) END`;

    const rows = await prisma.$queryRaw<any[]>`
      WITH base AS (
        SELECT op.status,
               op.amount * ${toArs}                            AS "amountArs",
               COALESCE(op."retentionAmount", 0) * ${toArs}    AS "retentionArs",
               NOT EXISTS (
                 SELECT 1 FROM "orden_pago_items" opi WHERE opi."ordenPagoId" = op.id
               )                                               AS "onAccount"
        FROM "orden_pagos" op
        LEFT JOIN "suppliers" s ON s.id = op."supplierId"
        WHERE ${where}
      )
      SELECT
        COALESCE(SUM("amountArs") FILTER (WHERE status = 'PAID'), 0)        AS "paidArs",
        COUNT(*) FILTER (WHERE status = 'PAID')::int                        AS "paidCount",
        COALESCE(SUM("amountArs") FILTER (WHERE status = 'EMITTED'), 0)     AS "pendingArs",
        COUNT(*) FILTER (WHERE status = 'EMITTED')::int                     AS "pendingCount",
        COALESCE(SUM("retentionArs") FILTER (WHERE status <> 'CANCELLED'), 0) AS "retentionArs",
        COUNT(*) FILTER (WHERE status <> 'CANCELLED' AND "retentionArs" > 0)::int AS "retentionCount",
        COALESCE(SUM("amountArs") FILTER (WHERE status <> 'CANCELLED' AND "onAccount"), 0) AS "onAccountArs",
        COUNT(*) FILTER (WHERE status <> 'CANCELLED' AND "onAccount")::int  AS "onAccountCount",
        COUNT(*) FILTER (WHERE status <> 'CANCELLED')::int                  AS "allCount",
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::int                   AS "cancelledCount"
      FROM base
    `;

    const s = rows[0] ?? {};
    return {
      paidArs:        Number(s.paidArs ?? 0),
      paidCount:      Number(s.paidCount ?? 0),
      pendingArs:     Number(s.pendingArs ?? 0),
      pendingCount:   Number(s.pendingCount ?? 0),
      retentionArs:   Number(s.retentionArs ?? 0),
      retentionCount: Number(s.retentionCount ?? 0),
      onAccountArs:   Number(s.onAccountArs ?? 0),
      onAccountCount: Number(s.onAccountCount ?? 0),
      statusCounts: {
        all:       Number(s.allCount ?? 0),
        EMITTED:   Number(s.pendingCount ?? 0),
        PAID:      Number(s.paidCount ?? 0),
        CANCELLED: Number(s.cancelledCount ?? 0),
      },
    };
  }

  async create(data: CreateOrdenPagoInput): Promise<OrdenPagoWithRelations> {
    const id = await prisma.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`;
    const opId = id[0].id;
    const companyId = data.companyId ?? (() => { throw new Error('companyId is required'); })();
    const currency = data.currency ?? 'ARS';
    const exchangeRate = data.exchangeRate ?? 1;
    const date = data.date ?? new Date();

    const fiscalMode = (data as any).fiscalMode ?? 'FORMAL';
    // Monto base: suma de facturas seleccionadas o, si es pago a cuenta, el importe explícito.
    const baseAmount = data.items.length > 0
      ? data.items.reduce((s, i) => s + i.amount, 0)
      : Number(data.amount ?? 0);
    // Ajustes: descuentos (RESTA) e intereses (SUMA) modifican el total a pagar.
    const ajustes = data.ajustes ?? [];
    const ajustesNet = ajustes.reduce((s, a) => s + (a.type === 'SUMA' ? a.amount : -a.amount), 0);
    // Excedente a cuenta: se le paga al proveedor por encima de lo imputado a
    // las facturas. Vive dentro de `amount` (no hay columna propia) y se
    // recupera restando ítems y ajustes — ver `onAccountAmountOf()`.
    const onAccountAmount = data.items.length > 0
      ? Math.round(Math.max(0, data.onAccountAmount ?? 0) * 100) / 100
      : 0;
    const totalAmount = baseAmount + ajustesNet + onAccountAmount;
    if (totalAmount <= 0) {
      throw new AppError('El total a pagar debe ser mayor a 0 luego de aplicar los ajustes', 400);
    }
    // Retenciones: a diferencia de los ajustes NO tocan `totalAmount` (las facturas
    // se cancelan por el bruto). Solo reducen el egreso real de dinero.
    const retenciones = data.retenciones ?? [];
    const retentionAmount = Math.round(retenciones.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    if (retentionAmount > totalAmount + 0.005) {
      throw new AppError('Las retenciones no pueden superar el total a pagar', 400);
    }

    // ── Formas de pago ──────────────────────────────────────────────────────
    // Lo que sale por cada medio. Su suma tiene que dar el NETO (total menos
    // retenciones). Los cheques suman como una línea CHECK por su total.
    const net = round2(totalAmount - retentionAmount);
    const { lines, attachCheques } = await this._buildPaymentLines(data, net, companyId);
    const methods = [...new Set(lines.map((l) => l.method))];
    const paymentMethod = methods.length === 1 ? methods[0] : 'MIXED';
    // Compatibilidad: la columna de la OP guarda la caja de la (primera) línea en
    // efectivo; la caja descuenta igual por línea (ver PrismaCashRegisterRepository).
    const effectiveCashRegisterId = lines.find((l) => l.method === 'CASH' && l.cashRegisterId)?.cashRegisterId ?? null;
    const headerBank = lines.length === 1 ? (lines[0].bank ?? data.bank ?? null) : (data.bank ?? null);
    const headerReference = lines.length === 1 ? (lines[0].reference ?? data.reference ?? null) : (data.reference ?? null);
    // La orden, sus ítems, ajustes, retenciones y cheques se confirman o se
    // revierten juntos. Antes eran trece queries sueltas: un fallo a mitad
    // dejaba una OP sin sus retenciones, o con los cheques a medio endosar y
    // el talonario ya avanzado.
    await prisma.$transaction(async (tx) => {
      // Numerar acá adentro y no antes: si la transacción se revierte, el
      // número vuelve al pool en vez de dejar un hueco en la correlatividad.
      const number = await this.getNextNumber(companyId, tx);

      await tx.$executeRaw`
        INSERT INTO "orden_pagos" (
          "id", "number", "supplierId", "userId", "cashRegisterId", "companyId",
          "date", "amount", "currency", "exchangeRate", "paymentMethod",
          "reference", "bank", "checkDueDate", "notes", "status", "retentionAmount",
          "createdAt", "updatedAt", "fiscalMode"
        ) VALUES (
          ${opId}, ${number}, ${data.supplierId}, ${data.userId},
          ${effectiveCashRegisterId}, ${companyId}, ${date},
          ${totalAmount},
          ${currency}, ${exchangeRate}, ${paymentMethod},
          ${headerReference}, ${headerBank},
          ${data.checkDueDate ?? null}, ${data.notes ?? null},
          'EMITTED', ${retentionAmount}, NOW(), NOW(), ${fiscalMode}
        )
      `;

      // Insert items (no financial movements yet — those happen on pay())
      for (const item of data.items) {
        const invRows = await tx.$queryRaw<{ id: string; purchaseId: string }[]>`
          SELECT id, "purchaseId" FROM "purchase_invoices" WHERE id = ${item.purchaseInvoiceId}
        `;
        if (!invRows[0]) throw new AppError('Factura de compra no encontrada', 404);
        const invoice = invRows[0];

        const itemId = await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`;
        await tx.$executeRaw`
          INSERT INTO "orden_pago_items" ("id", "ordenPagoId", "purchaseInvoiceId", "purchaseId", "amount")
          VALUES (${itemId[0].id}, ${opId}, ${item.purchaseInvoiceId}, ${invoice.purchaseId}, ${item.amount})
        `;
      }

      // Ajustes (descuentos / intereses)
      for (const aj of ajustes) {
        const ajId = await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`;
        await tx.$executeRaw`
          INSERT INTO "orden_pago_ajustes" ("id", "ordenPagoId", "accountId", "accountCode", "description", "type", "amount")
          VALUES (${ajId[0].id}, ${opId}, ${aj.accountId ?? null}, ${aj.accountCode ?? null}, ${aj.description}, ${aj.type}, ${aj.amount})
        `;
      }

      // Retenciones practicadas — cada una recibe su certificado RET-YYYY-NNNN
      for (const ret of retenciones) {
        const retId = await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`;
        const certificate = await this._getNextRetentionCertificate(companyId, tx);
        // Códigos ARCA (SICORE): se congelan acá. Si el pago no los trajo, salen de
        // la config del proveedor, para que la retención quede exportable igual.
        const arca = await this._resolveArcaCodes(ret, tx);
        await tx.$executeRaw`
          INSERT INTO "orden_pago_retenciones" (
            "id", "ordenPagoId", "supplierRetentionId", "type", "jurisdiction",
            "base", "baseAmount", "percentage", "amount", "arcaImpuesto", "arcaRegimen",
            "certificate", "notes"
          ) VALUES (
            ${retId[0].id}, ${opId}, ${ret.supplierRetentionId ?? null}, ${ret.type},
            ${ret.jurisdiction ?? null}, ${ret.base}, ${ret.baseAmount},
            ${ret.percentage}, ${ret.amount}, ${arca.impuesto}, ${arca.regimen},
            ${certificate}, ${ret.notes ?? null}
          )
        `;
      }

      // Formas de pago
      for (const l of lines) {
        await tx.$executeRaw`
          INSERT INTO "orden_pago_payments" ("id", "ordenPagoId", "method", "amount", "cashRegisterId", "bankAccountId", "bank", "reference")
          VALUES (gen_random_uuid()::text, ${opId}, ${l.method}, ${l.amount}, ${l.cashRegisterId ?? null}, ${l.bankAccountId ?? null}, ${l.bank ?? null}, ${l.reference ?? null})
        `;
      }

      // Cheques endosados / emitidos
      if (attachCheques) {
        await this._attachCheques(opId, companyId, fiscalMode, data, currency, tx);
      }
    });

    return this.findById(opId) as Promise<OrdenPagoWithRelations>;
  }

  /**
   * Arma las formas de pago de la OP y valida que cierren contra el neto.
   *  - Con `payments` (formato nuevo): cada línea + una CHECK por el total de
   *    cheques (de cartera y propios). La suma tiene que ser el neto exacto.
   *  - Sin `payments` (formato anterior, un solo método): una línea por el neto.
   */
  private async _buildPaymentLines(
    data: CreateOrdenPagoInput, net: number, companyId: string,
  ): Promise<{ lines: PaymentLineDraft[]; attachCheques: boolean }> {
    const enCartera = data.chequesEnCartera ?? [];
    const propios = data.chequesPropios ?? [];

    if (!data.payments && data.paymentMethod) {
      // Formato anterior: solo el efectivo mueve caja física.
      const method = data.paymentMethod;
      return {
        lines: [{
          method,
          amount: net,
          cashRegisterId: method === 'CASH' ? (data.cashRegisterId ?? null) : null,
          bank: data.bank ?? null,
          reference: data.reference ?? null,
        }],
        attachCheques: method === 'CHECK',
      };
    }

    const lines: PaymentLineDraft[] =
      (data.payments ?? []).map((p) => ({
        method: p.method,
        amount: round2(p.amount),
        cashRegisterId: p.method === 'CASH' ? (p.cashRegisterId ?? null) : null,
        bankAccountId: p.method === 'BANK_TRANSFER' ? (p.bankAccountId ?? null) : null,
        bank: p.bank ?? null,
        reference: p.reference ?? null,
      }));
    await this._assertBankAccounts(lines, companyId, data.currency ?? 'ARS');

    let chequesTotal = propios.reduce((s, c) => s + c.amount, 0);
    const { chequeIds, reciboIds } = splitCarteraIds(enCartera);
    if (chequeIds.length > 0) {
      const rows = await prisma.$queryRaw<{ amount: any }[]>`
        SELECT amount FROM "cheques" WHERE id IN (${Prisma.join(chequeIds)}) AND "companyId" = ${companyId}
      `;
      chequesTotal += rows.reduce((s, r) => s + Number(r.amount), 0);
    }
    if (reciboIds.length > 0) {
      const rows = await prisma.$queryRaw<{ amount: any }[]>`
        SELECT amount FROM "recibos" WHERE id IN (${Prisma.join(reciboIds)}) AND "companyId" = ${companyId}
      `;
      chequesTotal += rows.reduce((s, r) => s + Number(r.amount), 0);
    }
    chequesTotal = round2(chequesTotal);
    if (chequesTotal > 0) lines.push({ method: 'CHECK', amount: chequesTotal });

    if (lines.length === 0) throw new AppError('Indicá al menos una forma de pago', 400);
    const assigned = round2(lines.reduce((s, l) => s + l.amount, 0));
    const diff = round2(net - assigned);
    if (Math.abs(diff) > 0.01) {
      const fmt = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      throw new AppError(
        diff > 0
          ? `Las formas de pago suman $${fmt(assigned)}: faltan $${fmt(diff)} para el neto a pagar ($${fmt(net)}).`
          : `Las formas de pago suman $${fmt(assigned)}: sobran $${fmt(-diff)} sobre el neto a pagar ($${fmt(net)}). Si querés pagar de más, cargalo como excedente.`,
        400,
      );
    }
    return { lines, attachCheques: enCartera.length > 0 || propios.length > 0 };
  }

  /**
   * Las cuentas elegidas en las transferencias tienen que ser de la empresa,
   * estar activas y estar en la moneda de la OP (el débito se registra por el
   * mismo importe, sin conversión).
   */
  private async _assertBankAccounts(lines: PaymentLineDraft[], companyId: string, currency: string): Promise<void> {
    const ids = [...new Set(lines.map((l) => l.bankAccountId).filter((v): v is string => !!v))];
    if (ids.length === 0) return;
    const rows = await prisma.$queryRaw<{ id: string; name: string; currency: string; isActive: boolean }[]>`
      SELECT id, name, currency, "isActive" FROM "bank_accounts"
      WHERE id IN (${Prisma.join(ids)}) AND "companyId" = ${companyId}
    `;
    for (const id of ids) {
      const acc = rows.find((r) => r.id === id);
      if (!acc) throw new AppError('Cuenta bancaria no encontrada', 404);
      if (!acc.isActive) throw new AppError(`La cuenta bancaria "${acc.name}" está inactiva`, 400);
      if (acc.currency !== currency) {
        throw new AppError(`La cuenta bancaria "${acc.name}" es en ${acc.currency} y la orden de pago en ${currency}`, 400);
      }
    }
  }

  /**
   * Cada transferencia con cuenta elegida debita esa cuenta (movimiento DEBIT
   * con ordenPagoId + saldo). Idempotente: si la OP ya tiene débitos no repite.
   */
  private async _createBankDebits(op: OrdenPagoWithRelations, tx: Prisma.TransactionClient): Promise<void> {
    const transfers = (op.payments ?? []).filter((p) => p.method === 'BANK_TRANSFER' && p.bankAccountId);
    if (transfers.length === 0) return;
    const existing = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "bank_movements" WHERE "ordenPagoId" = ${op.id} LIMIT 1
    `;
    if (existing.length > 0) return;
    const fiscalMode = (op as any).fiscalMode ?? 'FORMAL';
    const supplierName = op.supplier?.name ? ` - ${op.supplier.name}` : '';
    for (const p of transfers) {
      const amount = Number(p.amount);
      // La cuenta se validó al crear la OP, pero pudo desactivarse en el medio.
      const [acc] = await tx.$queryRaw<{ name: string; isActive: boolean }[]>`
        SELECT name, "isActive" FROM "bank_accounts"
        WHERE id = ${p.bankAccountId} AND "companyId" = ${op.companyId}
        FOR UPDATE
      `;
      if (!acc) throw new AppError('Cuenta bancaria no encontrada', 404);
      if (!acc.isActive) {
        throw new AppError(`La cuenta bancaria "${acc.name}" está desactivada. Reactivala o anulá la orden de pago y cargala con otra cuenta.`, 400);
      }
      const touched = await tx.$executeRaw`
        UPDATE "bank_accounts" SET balance = balance - ${amount}, "updatedAt" = NOW()
        WHERE id = ${p.bankAccountId} AND "companyId" = ${op.companyId}
      `;
      if (touched === 0) throw new AppError('Cuenta bancaria no encontrada', 404);
      await tx.$executeRaw`
        INSERT INTO "bank_movements" (
          id, "bankAccountId", type, amount, description, date,
          "ordenPagoId", "companyId", "fiscalMode", "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid()::text, ${p.bankAccountId}, 'DEBIT', ${amount},
          ${`Orden de Pago ${op.number}${supplierName}${p.reference ? ` (op. ${p.reference})` : ''}`},
          NOW(), ${op.id}, ${op.companyId}, ${fiscalMode}, NOW(), NOW()
        )
      `;
    }
  }

  /** Anular una OP pagada devuelve a cada cuenta lo que su transferencia debitó. */
  private async _reverseBankDebits(op: OrdenPagoWithRelations, tx: Prisma.TransactionClient): Promise<void> {
    const debits = await tx.$queryRaw<{ id: string; bankAccountId: string; amount: any; fiscalMode: string }[]>`
      SELECT id, "bankAccountId", amount, "fiscalMode" FROM "bank_movements"
      WHERE "ordenPagoId" = ${op.id} AND type = 'DEBIT'
    `;
    for (const d of debits) {
      const amount = Number(d.amount);
      await tx.$executeRaw`
        UPDATE "bank_accounts" SET balance = balance + ${amount}, "updatedAt" = NOW()
        WHERE id = ${d.bankAccountId}
      `;
      // La reversa no lleva ordenPagoId: así un re-pago no la toma como débito.
      await tx.$executeRaw`
        INSERT INTO "bank_movements" (
          id, "bankAccountId", type, amount, description, date,
          "companyId", "fiscalMode", "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid()::text, ${d.bankAccountId}, 'CREDIT', ${amount},
          ${`Anulación Orden de Pago ${op.number}`}, NOW(), ${op.companyId}, ${d.fiscalMode}, NOW(), NOW()
        )
      `;
    }
  }

  /**
   * Códigos ARCA de la retención para el archivo de SICORE. Prioridad: lo que
   * mandó el pago → la config del proveedor → el default por tipo de impuesto
   * (Ganancias 217 / IVA 767). El régimen no tiene default: depende de la
   * actividad y lo carga el usuario en la ficha del proveedor.
   */
  private async _resolveArcaCodes(
    ret: CreateOrdenPagoRetencionInput,
    tx?: Prisma.TransactionClient
  ): Promise<{ impuesto: string | null; regimen: string | null }> {
    let impuesto = ret.arcaImpuesto || null;
    let regimen  = ret.arcaRegimen  || null;

    if ((!impuesto || !regimen) && ret.supplierRetentionId) {
      const [cfg] = await (tx ?? prisma).$queryRaw<{ arcaImpuesto: string | null; arcaRegimen: string | null }[]>`
        SELECT "arcaImpuesto", "arcaRegimen" FROM "supplier_retentions" WHERE id = ${ret.supplierRetentionId}
      `;
      impuesto = impuesto || cfg?.arcaImpuesto || null;
      regimen  = regimen  || cfg?.arcaRegimen  || null;
    }

    if (!impuesto) impuesto = ARCA_IMPUESTO_BY_TYPE[ret.type] ?? null;
    return { impuesto, regimen };
  }

  /**
   * Siguiente certificado RET-YYYY-NNNN. Las retenciones solo se practican al
   * pagar, así que la numeración sale de `orden_pago_retenciones`.
   */
  private async _getNextRetentionCertificate(
    companyId: string,
    tx?: Prisma.TransactionClient
  ): Promise<string> {
    return allocateDocumentNumber('RETENTION', companyId, { tx });
  }

  /**
   * Vincula cheques a la Orden de Pago:
   *  - chequesEnCartera: cheques de tercero (INGRESO) que se endosan al proveedor →
   *    quedan ENDOSADO, ligados a la OP y reasignados al proveedor.
   *  - chequesPropios: cheques propios (EGRESO) que se emiten, tomando la numeración
   *    de la chequera indicada (vía PrismaChequeRepository → consumeNextNumber).
   */
  private async _attachCheques(
    opId: string,
    companyId: string,
    fiscalMode: string,
    data: CreateOrdenPagoInput,
    currency: string,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const client = tx ?? prisma;
    // 1. Endosar cheques de tercero en cartera
    const { chequeIds, reciboIds } = splitCarteraIds(data.chequesEnCartera ?? []);

    // 1b. Cheques recibidos por cobranzas (viven en el recibo): el recibo pasa a
    // ENDOSADO y se crea el cheque ya endosado para que quede ligado a la OP.
    for (const reciboId of reciboIds) {
      const rows = await client.$queryRaw<{
        id: string; number: string; reference: string | null; bank: string | null; amount: any;
        currency: string; checkDueDate: Date | null; customerId: string | null; holder: string | null;
      }[]>`
        SELECT r.id, r.number, r.reference, r.bank, r.amount, r.currency, r."checkDueDate",
               r."customerId", cu.name AS holder
        FROM "recibos" r LEFT JOIN "customers" cu ON cu.id = r."customerId"
        WHERE r.id = ${reciboId} AND r."companyId" = ${companyId} AND r."paymentMethod" = 'CHECK'
          AND r.status = 'EMITTED' AND r."checkStatus" = 'PENDING'
        FOR UPDATE OF r
      `;
      const r = rows[0];
      if (!r) throw new AppError('El cheque seleccionado no está disponible en cartera para endosar', 400);
      const number = await allocateDocumentNumber('CHEQUE', companyId, { tx });
      await client.$executeRaw`
        INSERT INTO "cheques" ("id", "number", "type", "checkNumber", "bank", "amount", "currency", "dueDate",
          "issuer", "status", "notes", "customerId", "supplierId", "ordenPagoId", "userId", "companyId", "fiscalMode",
          "createdAt", "updatedAt")
        VALUES (${randomUUID()}, ${number}, 'INGRESO', ${r.reference}, ${r.bank}, ${r.amount}, ${r.currency}, ${r.checkDueDate},
          ${r.holder}, 'ENDOSADO', ${`Cheque cobrado en recibo ${r.number}, endosado en orden de pago`}, ${r.customerId},
          ${data.supplierId}, ${opId}, ${data.userId}, ${companyId}, ${fiscalMode}, NOW(), NOW())
      `;
      await client.$executeRaw`UPDATE "recibos" SET "checkStatus" = 'ENDOSADO', "updatedAt" = NOW() WHERE id = ${reciboId}`;
    }

    for (const chequeId of chequeIds) {
      const rows = await client.$queryRaw<{ id: string }[]>`
        SELECT id FROM "cheques"
        WHERE id = ${chequeId} AND "companyId" = ${companyId}
          AND "type" = 'INGRESO' AND "status" = 'PENDING' AND "ordenPagoId" IS NULL
      `;
      if (!rows[0]) {
        throw new AppError(`El cheque seleccionado no está disponible en cartera para endosar`, 400);
      }
      await client.$executeRaw`
        UPDATE "cheques"
        SET "status" = 'ENDOSADO',
            "ordenPagoId" = ${opId},
            "supplierId" = ${data.supplierId},
            "updatedAt" = NOW()
        WHERE id = ${chequeId} AND "companyId" = ${companyId}
      `;
    }

    // 2. Emitir cheques propios desde la chequera (numeración automática)
    const propios = data.chequesPropios ?? [];
    if (propios.length > 0) {
      const supRows = await client.$queryRaw<{ name: string }[]>`
        SELECT name FROM "suppliers" WHERE id = ${data.supplierId} LIMIT 1
      `;
      const supplierName = supRows[0]?.name;
      const chequeRepo = container.resolve<IChequeRepository>('ChequeRepository');
      for (const ch of propios) {
        await chequeRepo.create({
          type:        'EGRESO',
          checkNumber: ch.checkNumber,
          bank:        ch.bank,
          amount:      ch.amount,
          currency,
          dueDate:     ch.dueDate,
          beneficiary: supplierName,
          supplierId:  data.supplierId,
          chequeraId:  ch.chequeraId,
          ordenPagoId: opId,
          userId:      data.userId,
          companyId,
          fiscalMode,
        }, tx);
      }
    }
  }

  /**
   * Excedente pagado por encima de lo imputado a las facturas de la orden.
   *
   * No tiene columna propia: `amount` de la OP es
   *   suma(ítems) + ajustes netos + excedente,
   * así que el excedente se recupera restando los dos primeros. En una orden
   * sin ítems (pago a cuenta) devuelve 0 — ahí el total YA es el pago a cuenta.
   */
  private onAccountAmountOf(op: OrdenPagoWithRelations): number {
    if (op.items.length === 0) return 0;
    const itemsTotal = op.items.reduce((s, i) => s + Number(i.amount), 0);
    const ajustesNet = (op.ajustes ?? []).reduce(
      (s, a) => s + (a.type === 'SUMA' ? Number(a.amount) : -Number(a.amount)), 0
    );
    const excess = Number(op.amount) - itemsTotal - ajustesNet;
    return excess > 0.005 ? round2(excess) : 0;
  }

  /**
   * Registra el excedente de una orden de pago como CRÉDITO INTERNO en la
   * cuenta del proveedor: una nota interna CREDIT (la misma que crea el botón
   * "Nuevo ajuste" de la cuenta corriente) más su movimiento.
   *
   * Se hace como nota interna y no como un CREDIT suelto de la orden porque así
   * queda numerado, anulable y —sobre todo— separado del CREDIT que cancela las
   * facturas: en "Créditos disponibles" se ofrece solo el excedente.
   */
  private async _createExcedenteCreditoInterno(
    op: OrdenPagoWithRelations,
    amount: number,
    fiscalMode: 'FORMAL' | 'INFORMAL',
    tx: Prisma.TransactionClient
  ): Promise<void> {
    const noteId = (await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`)[0].id;
    const number = await allocateDocumentNumber('INTERNAL_NOTE', op.companyId, { tx });
    const reason = `Excedente de pago ${op.number}`;

    await tx.$executeRaw`
      INSERT INTO "internal_notes"
        (id, number, type, "customerId", "supplierId", "userId", "companyId",
         currency, amount, reason, notes, status)
      VALUES
        (${noteId}, ${number}, 'CREDIT', NULL, ${op.supplierId}, ${op.userId},
         ${op.companyId}, ${op.currency}, ${amount},
         ${reason}, ${'Generado automáticamente al pagar la orden ' + op.number}, 'ACTIVE')
    `;

    const movement = await this.createSupplierMovement({
      supplierId:  op.supplierId,
      ordenPagoId: op.id,
      type:        'CREDIT',
      amount,
      currency:    op.currency,
      description: `Crédito interno: ${reason} (${number})`,
      companyId:   op.companyId,
      fiscalMode,
    }, tx);

    // `internalNoteId` es lo que lo marca como crédito interno: la cuenta
    // corriente lo clasifica como 'NOTE' y queda disponible para imputar.
    await tx.$executeRaw`
      UPDATE "supplier_account_movements"
      SET "internalNoteId" = ${noteId}
      WHERE id = ${movement.id}
    `;
  }

  async pay(id: string): Promise<OrdenPagoWithRelations> {
    const op = await this.findById(id);
    if (!op) throw new AppError('Orden de pago no encontrada', 404);

    // Lecturas previas (no necesitan la transacción)
    const isPagoACuenta = op.items.length === 0;
    const onAccountAmount = this.onAccountAmountOf(op);
    const hasCuentaCorriente = await this._opHasCuentaCorriente(op);
    const existingMovement = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "supplier_account_movements" WHERE "ordenPagoId" = ${id} LIMIT 1
    `;

    // Estado + recalcs de facturas + cuenta corriente se confirman o
    // revierten juntos: un pago a medias dejaba la OP en PAID sin CREDIT.
    await prisma.$transaction(async (tx) => {
      // Mark the OP as PAID first so the per-invoice recalc counts its items.
      await tx.$executeRaw`
        UPDATE "orden_pagos" SET status = 'PAID', "updatedAt" = NOW() WHERE id = ${id}
      `;

      // Recompute each invoice status from the total imputed by PAID orders: a payment
      // for less than the invoice total leaves it PARTIALLY_PAID, never PAID.
      for (const item of op.items) {
        if (item.purchaseInvoiceId) {
          await this._recalcPurchaseInvoicePaymentStatus(item.purchaseInvoiceId, tx);
          if (item.purchaseId) await this._recalcPurchasePaymentStatus(item.purchaseId, tx);
        }
      }

      // Movimiento de cuenta corriente: toda OP con facturas (de contado o CC)
      // o pago a cuenta (sin facturas) → genera CREDIT.
      // El excedente genera su crédito interno SIEMPRE, incluso si todas las
      // facturas eran de contado: es plata entregada sin comprobante que la
      // respalde y tiene que quedar a favor nuestro en la cuenta del proveedor.
      if ((isPagoACuenta || hasCuentaCorriente || onAccountAmount > 0) && existingMovement.length === 0) {
        await this._createPaymentMovements(op, { isPagoACuenta, hasCuentaCorriente, onAccountAmount }, tx);
      }

      // Transferencias: debitan la cuenta bancaria elegida.
      await this._createBankDebits(op, tx);
    }, { timeout: 30000 });

    return this.findById(id) as Promise<OrdenPagoWithRelations>;
  }

  async cancel(id: string): Promise<OrdenPago> {
    const op = await this.findById(id);
    if (!op) throw new AppError('Orden de pago no encontrada', 404);

    // Only revert financial movements if the OP was already PAID
    if (op.status !== 'PAID') {
      await prisma.$executeRaw`
        UPDATE "orden_pagos" SET status = 'CANCELLED', "updatedAt" = NOW() WHERE id = ${id}
      `;
      const rows = await prisma.$queryRaw<RawOrdenPago[]>`SELECT * FROM "orden_pagos" WHERE id = ${id}`;
      return rows[0] as any as OrdenPago;
    }

    // Lectura previa (no necesita la transacción). El excedente cuenta: aunque
    // las facturas fueran de contado, generó un crédito interno que hay que
    // dar de baja junto con la orden.
    const onAccountAmount = this.onAccountAmountOf(op);
    const shouldReverseMovement =
      op.items.length === 0 || onAccountAmount > 0 || await this._opHasCuentaCorriente(op);

    // Estado + recalcs + reversa de cuenta corriente, todo o nada.
    await prisma.$transaction(async (tx) => {
      // Mark the OP cancelled first so the per-invoice recalc no longer counts its items.
      await tx.$executeRaw`
        UPDATE "orden_pagos" SET status = 'CANCELLED', "updatedAt" = NOW() WHERE id = ${id}
      `;

      // Recompute each invoice status from the remaining PAID orders (it may still be
      // PARTIALLY_PAID if other orders imputed part of it).
      for (const item of op.items) {
        if (item.purchaseInvoiceId) {
          await this._recalcPurchaseInvoicePaymentStatus(item.purchaseInvoiceId, tx);
          if (item.purchaseId) await this._recalcPurchasePaymentStatus(item.purchaseId, tx);
        } else {
          // Backward compat: items without purchaseInvoiceId use old paidAmount logic
          const amount = Number(item.amount);
          await tx.$executeRaw`
            UPDATE "purchases"
            SET "paidAmount" = GREATEST("paidAmount" - ${amount}, 0),
                "paymentStatus" = CASE
                  WHEN GREATEST("paidAmount" - ${amount}, 0) = 0     THEN 'PENDING'
                  WHEN GREATEST("paidAmount" - ${amount}, 0) < total THEN 'PARTIALLY_PAID'
                  ELSE 'PAID'
                END,
                "updatedAt" = NOW()
            WHERE id = ${item.purchaseId}
          `;
        }
      }

      // Reverse supplier account movement for CC invoices or pago a cuenta (no invoices)
      if (shouldReverseMovement) {
        await this.cancelSupplierMovement(id, tx);
      }

      // Las transferencias vuelven a las cuentas bancarias que debitaron.
      await this._reverseBankDebits(op, tx);
    }, { timeout: 30000 });

    const rows = await prisma.$queryRaw<RawOrdenPago[]>`
      SELECT * FROM "orden_pagos" WHERE id = ${id}
    `;
    return rows[0] as any as OrdenPago;
  }

  /**
   * Movimientos de cuenta corriente de una OP pagada: crédito por lo pagado (en
   * la moneda de cada factura), uno por cada ajuste y el crédito interno del
   * excedente. Lo usan `pay` y `syncOrdenPagoMovements`.
   */
  private async _createPaymentMovements(
    op: OrdenPagoWithRelations,
    flags: { isPagoACuenta: boolean; hasCuentaCorriente: boolean; onAccountAmount: number },
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const { isPagoACuenta, hasCuentaCorriente, onAccountAmount } = flags;
    const fiscalMode = ((op as any).fiscalMode ?? 'FORMAL') as 'FORMAL' | 'INFORMAL';

    if (onAccountAmount > 0) {
      await this._createExcedenteCreditoInterno(op, onAccountAmount, fiscalMode, tx);
    }

    if (isPagoACuenta) {
      // Sin facturas: un solo movimiento, en la moneda de liquidación de la OP.
      await this.createSupplierMovement({
        supplierId: op.supplierId,
        ordenPagoId: op.id,
        type: 'CREDIT',
        amount: Number(op.amount),
        currency: op.currency,
        description: `Pago a cuenta ${op.number}`,
        companyId: op.companyId,
        fiscalMode,
      }, tx);
    } else if (hasCuentaCorriente) {
      // Con facturas: una OP puede pagar facturas en más de una moneda (el
      // frontend convierte los ítems en USD a la moneda de liquidación con
      // `op.exchangeRate`). Reconstruimos el monto en la moneda PROPIA de
      // cada factura para no netear USD contra ARS en la cuenta corriente.
      // También en el MODO FISCAL de cada factura: si la OP (p.ej. cargada en
      // "Ambos") paga una factura de otro modo, el crédito tiene que caer en la
      // misma cuenta que el débito, o un modo queda con deuda y el otro a favor.
      const key = (fm: string, curr: string) => `${fm}|${curr}`;
      const byCurrency = new Map<string, number>();
      for (const item of op.items) {
        const invCurrency = item.purchaseInvoiceId ? (item.invoice?.currency ?? op.currency) : op.currency;
        const invMode = (item.purchaseInvoiceId ? item.invoice?.fiscalMode : null) ?? fiscalMode;
        const converted = invCurrency === op.currency
          ? Number(item.amount)
          : Number(item.amount) / Number(op.exchangeRate);
        const k = key(invMode, invCurrency);
        byCurrency.set(k, (byCurrency.get(k) ?? 0) + converted);
      }
      // Ajustes (descuentos/intereses): no están atados a una factura, quedan
      // en la moneda de liquidación de la propia OP.
      const ajustesNet = (op.ajustes ?? []).reduce(
        (s, a) => s + (a.type === 'SUMA' ? Number(a.amount) : -Number(a.amount)), 0
      );
      if (ajustesNet !== 0) {
        const k = key(fiscalMode, op.currency);
        byCurrency.set(k, (byCurrency.get(k) ?? 0) + ajustesNet);
      }

      for (const [k, amount] of byCurrency) {
        if (Math.abs(amount) < 0.005) continue;
        const [mode, curr] = k.split('|') as ['FORMAL' | 'INFORMAL', string];
        await this.createSupplierMovement({
          supplierId: op.supplierId,
          ordenPagoId: op.id,
          type: amount > 0 ? 'CREDIT' : 'DEBIT',
          amount: Math.abs(amount),
          currency: curr,
          description: `Orden de Pago ${op.number}`,
          companyId: op.companyId,
          fiscalMode: mode,
        }, tx);
      }

      // El movimiento de arriba es la plata que sale (neto de ajustes). Cada
      // ajuste lleva su propio movimiento para que lo imputado a las facturas
      // quede cancelado en la cuenta: el descuento obtenido también baja la
      // deuda (CREDIT) y el interés es deuda nueva que este pago cubre (DEBIT).
      for (const a of op.ajustes ?? []) {
        const isDiscount = a.type === 'RESTA';
        const movement = await this.createSupplierMovement({
          supplierId: op.supplierId,
          ordenPagoId: op.id,
          type: isDiscount ? 'CREDIT' : 'DEBIT',
          amount: Number(a.amount),
          currency: op.currency,
          description: `${isDiscount ? 'Descuento obtenido' : 'Interés/recargo'}: ${a.description} (${op.number})`,
          companyId: op.companyId,
          fiscalMode,
        }, tx);
        await tx.$executeRaw`
          UPDATE "supplier_account_movements" SET "ordenPagoAjusteId" = ${a.id} WHERE id = ${movement.id}
        `;
      }
    }
  }

  /**
   * Genera los movimientos de una OP ya PAGADA que no los tenga (p.ej. OPs que
   * pagaron facturas de contado antes de que el contado impactara la cuenta
   * corriente). Idempotente: si ya tiene movimientos no hace nada.
   */
  async syncOrdenPagoMovements(id: string): Promise<boolean> {
    const op = await this.findById(id);
    if (!op || (op as any).status !== 'PAID') return false;
    const existing = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "supplier_account_movements" WHERE "ordenPagoId" = ${id} LIMIT 1
    `;
    if (existing.length > 0) return false;
    const isPagoACuenta = op.items.length === 0;
    const onAccountAmount = this.onAccountAmountOf(op);
    const hasCuentaCorriente = await this._opHasCuentaCorriente(op);
    if (!isPagoACuenta && !hasCuentaCorriente && onAccountAmount <= 0) return false;
    await prisma.$transaction(
      (tx) => this._createPaymentMovements(op, { isPagoACuenta, hasCuentaCorriente, onAccountAmount }, tx),
      { timeout: 30000 },
    );
    return true;
  }

  // True when this OP impacts the supplier's cuenta corriente. Every purchase
  // invoice does (contado included: its debit is in the account, so its payment
  // must credit it — before, an OP paying CC + contado credited the contado part
  // without the matching debit). Legacy items linked only to a purchase still
  // follow that purchase's saleCondition.
  private async _opHasCuentaCorriente(op: OrdenPagoWithRelations): Promise<boolean> {
    if (op.items.some((i) => i.purchaseInvoiceId)) return true;
    // Legacy fallback: items linked only to a purchase
    const purchaseIds = [...new Set(op.items.map((i) => i.purchaseId).filter(Boolean) as string[])];
    if (purchaseIds.length > 0) {
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "purchases"
        WHERE id IN (${Prisma.join(purchaseIds)}) AND "saleCondition" = 'CUENTA_CORRIENTE'
        LIMIT 1
      `;
      if (rows.length > 0) return true;
    }
    return false;
  }

  // Recompute a purchase invoice's status from the total imputed by PAID orders of
  // payment PLUS manual cuenta-corriente adjustments (supplier_cc_adjustment_items):
  // nothing → PENDING, less than the total → PARTIALLY_PAID, full → PAID.
  // Se usa tanto para facturas/ND (deuda que se paga) como para NC (crédito que
  // se consume) — en ambos casos "total imputado" reduce el saldo del comprobante.
  // Compara lo pagado contra pi.amount EN LA MONEDA DE LA FACTURA: si la OP se
  // liquidó en otra moneda (p.ej. factura en USD pagada en ARS), el monto del
  // ítem se reconstruye a la moneda de la factura dividiendo por la cotización
  // usada en esa OP. Sin esto, una factura USD 8.000 pagada con $12.000.000
  // ARS quedaba "PAID" con solo comparar los números sin convertir. Los ítems de
  // ajuste ya se registran en la moneda de la factura (mismo control al crear el
  // ajuste), no requieren conversión.
  private async _recalcPurchaseInvoicePaymentStatus(invoiceId: string, tx?: Prisma.TransactionClient): Promise<void> {
    await (tx ?? prisma).$executeRaw`
      UPDATE "purchase_invoices" pi
      SET status = CASE
            WHEN paid.total <= 0                  THEN 'PENDING'
            WHEN paid.total < pi.amount - 0.01    THEN 'PARTIALLY_PAID'
            ELSE 'PAID'
          END,
          "updatedAt" = NOW()
      FROM (
        SELECT
          COALESCE((
            SELECT SUM(
              CASE WHEN op.currency = pi2.currency
                   THEN opi.amount
                   ELSE opi.amount / NULLIF(op."exchangeRate", 0)
              END
            )
            FROM "orden_pago_items" opi
            JOIN "orden_pagos" op ON op.id = opi."ordenPagoId"
            WHERE opi."purchaseInvoiceId" = ${invoiceId} AND op.status = 'PAID'
          ), 0)
          +
          COALESCE((
            SELECT SUM(item.amount)
            FROM "supplier_cc_adjustment_items" item
            WHERE item."purchaseInvoiceId" = ${invoiceId}
          ), 0) AS total
        FROM "purchase_invoices" pi2
        WHERE pi2.id = ${invoiceId}
      ) paid
      WHERE pi.id = ${invoiceId}
    `;
  }

  private async _recalcPurchasePaymentStatus(purchaseId: string, tx?: Prisma.TransactionClient): Promise<void> {
    await (tx ?? prisma).$executeRaw`
      UPDATE "purchases"
      SET "paymentStatus" = CASE
        WHEN NOT EXISTS (SELECT 1 FROM "purchase_invoices" WHERE "purchaseId" = ${purchaseId}) THEN 'PENDING'
        WHEN NOT EXISTS (SELECT 1 FROM "purchase_invoices" WHERE "purchaseId" = ${purchaseId} AND status <> 'PAID') THEN 'PAID'
        WHEN EXISTS     (SELECT 1 FROM "purchase_invoices" WHERE "purchaseId" = ${purchaseId} AND status IN ('PAID', 'PARTIALLY_PAID')) THEN 'PARTIALLY_PAID'
        ELSE 'PENDING'
      END,
      "updatedAt" = NOW()
      WHERE id = ${purchaseId}
    `;
  }

  // ── Supplier current account ──────────────────────────────────────────────

  // Saldo por moneda: nunca se netea una deuda en USD contra un pago en ARS.
  async getSupplierBalance(supplierId: string, companyId?: string, fiscalMode?: string, tx?: Prisma.TransactionClient): Promise<Record<string, number>> {
    const conditions: Prisma.Sql[] = [Prisma.sql`"supplierId" = ${supplierId}`];
    if (companyId) conditions.push(Prisma.sql`"companyId" = ${companyId}`);
    if (fiscalMode) conditions.push(Prisma.sql`"fiscalMode" = ${fiscalMode}`);
    const where = Prisma.join(conditions, ' AND ');

    const rows = await (tx ?? prisma).$queryRaw<{ currency: string; balance: any }[]>`
      SELECT currency,
        COALESCE(
          SUM(CASE WHEN type = 'DEBIT'  THEN amount ELSE 0 END) -
          SUM(CASE WHEN type = 'CREDIT' THEN amount ELSE 0 END),
          0
        ) AS balance
      FROM "supplier_account_movements"
      WHERE ${where}
      GROUP BY currency
    `;
    const result: Record<string, number> = {};
    for (const r of rows) result[r.currency] = Number(r.balance ?? 0);
    return result;
  }

  // Saldo de una sola moneda (uso interno: running balance de un movimiento nuevo).
  private async _getSupplierCurrencyBalance(
    supplierId: string, currency: string, companyId?: string, tx?: Prisma.TransactionClient
  ): Promise<number> {
    const conditions: Prisma.Sql[] = [Prisma.sql`"supplierId" = ${supplierId}`, Prisma.sql`currency = ${currency}`];
    if (companyId) conditions.push(Prisma.sql`"companyId" = ${companyId}`);
    const where = Prisma.join(conditions, ' AND ');

    const rows = await (tx ?? prisma).$queryRaw<{ balance: any }[]>`
      SELECT COALESCE(
        SUM(CASE WHEN type = 'DEBIT'  THEN amount ELSE 0 END) -
        SUM(CASE WHEN type = 'CREDIT' THEN amount ELSE 0 END),
        0
      ) AS balance
      FROM "supplier_account_movements"
      WHERE ${where}
    `;
    return Number(rows[0]?.balance ?? 0);
  }

  async getSupplierMovements(
    supplierId: string,
    pagination: PaginationParams,
    companyId?: string,
    filters?: SupplierMovementFilters,
    fiscalMode?: string
  ): Promise<PaginatedResult<SupplierAccountMovement> & { openingBalance: Record<string, number> }> {
    const { page = 1, limit = 20 } = pagination;
    const offset = (page - 1) * limit;

    // Clasificación del origen (consistente entre WHERE y SELECT)
    const kindExpr = Prisma.sql`
      CASE
        WHEN sam."internalNoteId" IS NOT NULL          THEN 'NOTE'
        WHEN sam.description ILIKE 'Retenciones%'       THEN 'RETENTION'
        WHEN pi.type LIKE 'NOTA_CREDITO%'               THEN 'NC'
        WHEN pi.type LIKE 'NOTA_DEBITO%'                THEN 'ND'
        WHEN pi.id IS NOT NULL                          THEN 'FC'
        WHEN sam."adjustmentId" IS NOT NULL             THEN 'ADJUSTMENT'
        WHEN sam."ordenPagoAjusteId" IS NOT NULL        THEN 'ADJUSTMENT'
        WHEN sam."ordenPagoId" IS NOT NULL              THEN 'OP'
        WHEN sam."purchaseId" IS NOT NULL               THEN 'PURCHASE'
        ELSE 'OTHER'
      END`;

    const conditions: Prisma.Sql[] = [Prisma.sql`sam."supplierId" = ${supplierId}`];
    if (companyId) conditions.push(Prisma.sql`sam."companyId" = ${companyId}`);
    if (fiscalMode) conditions.push(Prisma.sql`sam."fiscalMode" = ${fiscalMode}`);
    if (filters?.type) conditions.push(Prisma.sql`sam.type = ${filters.type}`);
    if (filters?.currency) conditions.push(Prisma.sql`sam.currency = ${filters.currency}`);
    const from = filters?.dateFrom ? startOfDay(String(filters.dateFrom)) : undefined;
    const to   = filters?.dateTo ? endOfDay(String(filters.dateTo)) : undefined;
    if (from) conditions.push(Prisma.sql`sam."createdAt" >= ${from}`);
    if (to)   conditions.push(Prisma.sql`sam."createdAt" <= ${to}`);
    if (filters?.search) {
      const term = `%${filters.search}%`;
      conditions.push(Prisma.sql`(
        sam.description ILIKE ${term} OR op.number ILIKE ${term}
        OR pi.number ILIKE ${term} OR pu.number ILIKE ${term} OR inn.number ILIKE ${term}
      )`);
    }
    if (filters?.kinds && filters.kinds.length > 0) {
      conditions.push(Prisma.sql`(${kindExpr}) IN (${Prisma.join(filters.kinds)})`);
    }
    const where = Prisma.join(conditions, ' AND ');

    const joins = Prisma.sql`
      FROM "supplier_account_movements" sam
      LEFT JOIN "orden_pagos"        op  ON op.id  = sam."ordenPagoId"
      LEFT JOIN "purchase_invoices"  pi  ON pi.id  = sam."purchaseInvoiceId"
      LEFT JOIN "purchases"          pu  ON pu.id  = sam."purchaseId"
      LEFT JOIN "internal_notes"     inn ON inn.id = sam."internalNoteId"
      WHERE ${where}`;

    const [countRows, rows] = await Promise.all([
      prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count ${joins}`,
      prisma.$queryRaw<(RawMovement & { kind: string; purchaseInvoiceId: string | null; docNumber: string | null })[]>`
        SELECT sam.*,
               (${kindExpr}) AS kind,
               COALESCE(op.number, pi.number, pu.number, inn.number) AS "docNumber",
               COALESCE(pi.date, op.date, pu.date, inn."createdAt", sam."createdAt") AS "docDate"
        ${joins}
        ORDER BY sam."createdAt" DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
    ]);

    // Saldo al inicio, por moneda: balance acumulado de TODOS los movimientos
    // anteriores a `dateFrom` (independiente de los filtros de tipo/kind del rango).
    const openingBalance: Record<string, number> = {};
    if (filters?.dateFrom) {
      const from = new Date(filters.dateFrom);
      const openConds: Prisma.Sql[] = [
        Prisma.sql`sam."supplierId" = ${supplierId}`,
        Prisma.sql`sam."createdAt" < ${from}`,
      ];
      if (companyId) openConds.push(Prisma.sql`sam."companyId" = ${companyId}`);
      if (fiscalMode) openConds.push(Prisma.sql`sam."fiscalMode" = ${fiscalMode}`);
      const openRows = await prisma.$queryRaw<{ currency: string; opening: any }[]>`
        SELECT sam.currency, COALESCE(SUM(CASE WHEN sam.type = 'DEBIT' THEN sam.amount ELSE -sam.amount END), 0) AS opening
        FROM "supplier_account_movements" sam
        WHERE ${Prisma.join(openConds, ' AND ')}
        GROUP BY sam.currency
      `;
      for (const r of openRows) openingBalance[r.currency] = Number(r.opening ?? 0);
    }

    const total = Number(countRows[0]?.count ?? 0);
    return {
      data: rows as any as SupplierAccountMovement[],
      total, page, limit,
      totalPages: Math.ceil(total / limit),
      openingBalance,
    };
  }

  async createSupplierMovement(data: CreateSupplierMovementInput, tx?: Prisma.TransactionClient): Promise<SupplierAccountMovement> {
    // El saldo del proveedor sale de un SUM sobre los movimientos y se guarda
    // como foto en la columna `balance`. Eso es un read-modify-write, así que
    // necesita transacción propia si el llamador no trajo una: un advisory lock
    // fuera de transacción se libera de inmediato y no serializa nada.
    if (!tx) {
      return prisma.$transaction((t) => this._createSupplierMovementWithTx(t, data));
    }
    return this._createSupplierMovementWithTx(tx, data);
  }

  private async _createSupplierMovementWithTx(
    client: Prisma.TransactionClient,
    data: CreateSupplierMovementInput
  ): Promise<SupplierAccountMovement> {
    const companyId = data.companyId ?? (() => { throw new Error('companyId is required'); })();
    const currency = data.currency ?? 'ARS';
    const fiscalMode = data.fiscalMode ?? 'FORMAL';

    // Serializa la cuenta corriente de este (proveedor, moneda, empresa).
    // No hay una fila de cuenta que bloquear con FOR UPDATE —el saldo es
    // derivado—, así que el lock va sobre la clave lógica. Sin él, dos pagos
    // simultáneos al mismo proveedor suman sobre el mismo saldo viejo y la
    // columna `balance` del extracto queda inconsistente.
    await client.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtext(${`supplier_cc:${companyId}:${data.supplierId}:${currency}`})::bigint
      )
    `;

    const currentBalance = await this._getSupplierCurrencyBalance(data.supplierId, currency, companyId, client);
    const newBalance = data.type === 'DEBIT'
      ? currentBalance + data.amount
      : currentBalance - data.amount;

    const movId = await client.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`;

    await client.$executeRaw`
      INSERT INTO "supplier_account_movements" (
        "id", "supplierId", "ordenPagoId", "purchaseId", "purchaseInvoiceId",
        "type", "amount", "currency", "balance", "description", "companyId", "fiscalMode"
      ) VALUES (
        ${movId[0].id}, ${data.supplierId},
        ${data.ordenPagoId ?? null}, ${data.purchaseId ?? null}, ${data.purchaseInvoiceId ?? null},
        ${data.type}, ${data.amount}, ${currency},
        ${newBalance}, ${data.description ?? null}, ${companyId}, ${fiscalMode}
      )
    `;

    const rows = await client.$queryRaw<RawMovement[]>`
      SELECT * FROM "supplier_account_movements" WHERE id = ${movId[0].id}
    `;
    return rows[0] as any as SupplierAccountMovement;
  }

  // Una OP cancelada no debe seguir figurando en la cuenta corriente del
  // proveedor — igual que una factura anulada, sus movimientos se eliminan
  // directamente (sin dejar un asiento de "Reversión") en vez de compensarlos.
  async cancelSupplierMovement(ordenPagoId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? prisma;
    // El crédito interno del excedente vive en una nota interna aparte: se anula
    // antes de borrar los movimientos, si no queda activa sin respaldo.
    await client.$executeRaw`
      UPDATE "internal_notes" SET status = 'CANCELLED', "updatedAt" = NOW()
      WHERE id IN (
        SELECT "internalNoteId" FROM "supplier_account_movements"
        WHERE "ordenPagoId" = ${ordenPagoId} AND "internalNoteId" IS NOT NULL
      )
    `;
    await client.$executeRaw`
      DELETE FROM "supplier_account_movements" WHERE "ordenPagoId" = ${ordenPagoId}
    `;
  }

  // Reverses the supplier account movement(s) generated by a purchase / NC / ND
  // when that purchase is cancelled. Adds an opposite-sign movement preserving
  // history (does not delete the original).
  async reverseSupplierMovementByPurchase(purchaseId: string): Promise<void> {
    const rows = await prisma.$queryRaw<RawMovement[]>`
      SELECT * FROM "supplier_account_movements"
      WHERE "purchaseId" = ${purchaseId} AND "description" NOT LIKE 'Reversión:%'
    `;
    for (const original of rows) {
      await this.createSupplierMovement({
        supplierId: original.supplierId,
        purchaseId,
        type: original.type === 'CREDIT' ? 'DEBIT' : 'CREDIT',
        amount: Number(original.amount),
        currency: original.currency,
        description: `Reversión: ${original.description ?? ''}`.trim(),
        companyId: original.companyId,
        fiscalMode: (original.fiscalMode ?? 'FORMAL') as 'FORMAL' | 'INFORMAL',
      });
    }
  }

  // Re-syncs the supplier current-account movements derived from a purchase invoice.
  // The invoice is now the document that drives the debt:
  //   * Main movement: Factura/Nota de Débito → DEBIT (we owe more);
  //     Nota de Crédito → CREDIT (we owe less). `amount` already includes
  //     percepciones / otros tributos (folded in by the form), so no separate
  //     tributos movement is needed. Retenciones are NOT part of the invoice:
  //     they are withheld when paying (see OrdenPagoRetencion).
  // Idempotent: deletes existing movements for this invoice first. Applies to
  // every invoice with a supplier (contado included) since 2026-11-07.
  async syncPurchaseInvoiceMovements(purchaseInvoiceId: string): Promise<void> {
    // Always clear previous movements for this invoice (balance is recomputed on read)
    await prisma.$executeRaw`
      DELETE FROM "supplier_account_movements" WHERE "purchaseInvoiceId" = ${purchaseInvoiceId}
    `;

    // Read the invoice's own fields; fall back to the (legacy) linked purchase
    // for supplier/currency/saleCondition when the invoice predates standalone mode.
    const rows = await prisma.$queryRaw<{
      number: string; purchaseId: string | null; companyId: string; fiscalMode: string | null;
      type: string; amount: any; supplierId: string | null; saleCondition: string | null; currency: string | null;
    }[]>`
      SELECT pi.number, pi."purchaseId", pi."companyId", pi."fiscalMode", pi.type, pi.amount,
             COALESCE(pi."supplierId", p."supplierId")          AS "supplierId",
             COALESCE(pi."saleCondition", p."saleCondition")    AS "saleCondition",
             COALESCE(pi.currency, p.currency::text, 'ARS')     AS currency
      FROM "purchase_invoices" pi
      LEFT JOIN "purchases" p ON p.id = pi."purchaseId"
      WHERE pi.id = ${purchaseInvoiceId}
    `;
    const inv = rows[0];
    // Toda factura/ND/NC con proveedor impacta la cuenta corriente, sea de
    // contado o no (el pago de contado se acredita con su Orden de Pago).
    if (!inv || !inv.supplierId) return;

    const isNC = String(inv.type).startsWith('NOTA_CREDITO');
    const isND = String(inv.type).startsWith('NOTA_DEBITO');
    const mainType: 'DEBIT' | 'CREDIT' = isNC ? 'CREDIT' : 'DEBIT';
    const docLabel = isNC ? 'Nota de Crédito' : isND ? 'Nota de Débito' : 'Factura';

    const fiscalMode = (inv.fiscalMode ?? 'FORMAL') as 'FORMAL' | 'INFORMAL';
    const currency = inv.currency ?? 'ARS';

    // Main movement: full invoice amount (incl. percepciones / otros tributos)
    const amount = Number(inv.amount);
    if (amount > 0) {
      await this.createSupplierMovement({
        supplierId: inv.supplierId,
        purchaseId: inv.purchaseId ?? undefined,
        purchaseInvoiceId,
        type: mainType,
        amount,
        currency,
        description: `${docLabel} en CC: ${inv.number}`,
        companyId: inv.companyId,
        fiscalMode,
      });
    }
  }

  // ── Imputación manual de cuenta corriente (fuera del flujo de OP) ──────────

  // Débitos abiertos (FC/ND) + créditos disponibles (NC sueltas + movimientos
  // CREDIT sin factura, ej. pago a cuenta) para armar un ajuste. `appliedTotal`
  // ya descuenta lo imputado por OPs pagadas y por ajustes previos.
  async getOpenAccountItems(
    supplierId: string, companyId?: string, tx?: Prisma.TransactionClient
  ): Promise<{ debits: OpenDebitItem[]; credits: OpenCreditItem[] }> {
    const client = tx ?? prisma;

    const debitRows = await client.$queryRaw<{
      purchaseInvoiceId: string; number: string; type: string; currency: string;
      amount: any; dueDate: Date | null; appliedTotal: any;
    }[]>`
      SELECT pi.id AS "purchaseInvoiceId", pi.number, pi.type, pi.currency, pi.amount, pi."dueDate",
        COALESCE((
          SELECT SUM(CASE WHEN op.currency = pi.currency THEN opi.amount ELSE opi.amount / NULLIF(op."exchangeRate", 0) END)
          FROM "orden_pago_items" opi
          JOIN "orden_pagos" op ON op.id = opi."ordenPagoId"
          WHERE opi."purchaseInvoiceId" = pi.id AND op.status = 'PAID'
        ), 0)
        +
        COALESCE((
          SELECT SUM(amount) FROM "supplier_cc_adjustment_items" WHERE side = 'DEBIT' AND "purchaseInvoiceId" = pi.id
        ), 0) AS "appliedTotal"
      FROM "purchase_invoices" pi
      WHERE pi."supplierId" = ${supplierId}
        ${companyId ? Prisma.sql`AND pi."companyId" = ${companyId}` : Prisma.empty}
        AND pi.status IN ('PENDING', 'PARTIALLY_PAID')
        AND pi.type NOT LIKE 'NOTA_CREDITO%'
      ORDER BY pi."createdAt" ASC
    `;

    const ncRows = await client.$queryRaw<{
      purchaseInvoiceId: string; number: string; currency: string; amount: any;
      date: Date; appliedTotal: any;
    }[]>`
      SELECT pi.id AS "purchaseInvoiceId", pi.number, pi.currency, pi.amount, pi.date,
        COALESCE((
          SELECT SUM(amount) FROM "supplier_cc_adjustment_items" WHERE side = 'CREDIT' AND "purchaseInvoiceId" = pi.id
        ), 0) AS "appliedTotal"
      FROM "purchase_invoices" pi
      WHERE pi."supplierId" = ${supplierId}
        ${companyId ? Prisma.sql`AND pi."companyId" = ${companyId}` : Prisma.empty}
        AND pi.status IN ('PENDING', 'PARTIALLY_PAID')
        AND pi.type LIKE 'NOTA_CREDITO%'
      ORDER BY pi."createdAt" ASC
    `;

    // Créditos realmente disponibles para imputar. Solo dos orígenes:
    //  - crédito interno (nota interna CREDIT): el excedente de un pago o un
    //    ajuste manual a favor nuestro,
    //  - orden de pago SIN facturas, es decir un pago a cuenta puro.
    //
    // El CREDIT de una orden que sí imputó facturas queda excluido: esa plata ya
    // se consumió al cancelarlas. Antes se ofrecía igual y volver a imputarla
    // descuadraba la cuenta (crédito fantasma). Lo mismo el residuo de un ajuste
    // de cuenta corriente ("Ajuste CC" / "Diferencia de cambio"): nace cerrando
    // los débitos de ese mismo ajuste (`manualAmount` nunca supera la diferencia).
    const movRows = await client.$queryRaw<{
      movementId: string; description: string | null; currency: string; amount: any; createdAt: Date; appliedTotal: any;
    }[]>`
      SELECT sam.id AS "movementId", sam.description, sam.currency, sam.amount, sam."createdAt",
        COALESCE((
          SELECT SUM(amount) FROM "supplier_cc_adjustment_items" WHERE "movementId" = sam.id
        ), 0) AS "appliedTotal"
      FROM "supplier_account_movements" sam
      WHERE sam."supplierId" = ${supplierId}
        ${companyId ? Prisma.sql`AND sam."companyId" = ${companyId}` : Prisma.empty}
        AND sam.type = 'CREDIT'
        AND sam."purchaseInvoiceId" IS NULL
        AND (
          (sam."internalNoteId" IS NOT NULL AND EXISTS (
            SELECT 1 FROM "internal_notes" n WHERE n.id = sam."internalNoteId" AND n.status = 'ACTIVE'
          ))
          OR (
            sam."ordenPagoId" IS NOT NULL
            AND NOT EXISTS (
              SELECT 1 FROM "orden_pago_items" opi WHERE opi."ordenPagoId" = sam."ordenPagoId"
            )
          )
        )
      ORDER BY sam."createdAt" ASC
    `;

    // Notas de débito internas (incluye cheques propios rechazados): deuda sin
    // comprobante del proveedor, imputable igual que una factura.
    const ndInternaRows = await client.$queryRaw<{
      movementId: string; number: string; currency: string; amount: any; createdAt: Date; appliedTotal: any;
    }[]>`
      SELECT sam.id AS "movementId", n.number, sam.currency, sam.amount, sam."createdAt",
        COALESCE((
          SELECT SUM(amount) FROM "supplier_cc_adjustment_items" WHERE side = 'DEBIT' AND "movementId" = sam.id
        ), 0) AS "appliedTotal"
      FROM "supplier_account_movements" sam
      JOIN "internal_notes" n ON n.id = sam."internalNoteId"
      WHERE sam."supplierId" = ${supplierId}
        ${companyId ? Prisma.sql`AND sam."companyId" = ${companyId}` : Prisma.empty}
        AND sam.type = 'DEBIT'
        AND n.type = 'DEBIT'
        AND n.status = 'ACTIVE'
      ORDER BY sam."createdAt" ASC
    `;

    const debits: OpenDebitItem[] = [
      ...debitRows.map((r) => ({
        source: 'INVOICE' as const,
        purchaseInvoiceId: r.purchaseInvoiceId, number: r.number, type: r.type, currency: r.currency,
        amount: Number(r.amount), appliedTotal: Number(r.appliedTotal),
        balance: Number(r.amount) - Number(r.appliedTotal), dueDate: r.dueDate,
      })),
      ...ndInternaRows.map((r) => ({
        source: 'MOVEMENT' as const,
        movementId: r.movementId, number: r.number, type: 'NOTA_DEBITO_INTERNA', currency: r.currency,
        amount: Number(r.amount), appliedTotal: Number(r.appliedTotal),
        balance: Number(r.amount) - Number(r.appliedTotal), dueDate: null,
      })),
    ].filter((d) => d.balance > 0.01);

    const ncCredits: OpenCreditItem[] = ncRows
      .map((r) => ({
        source: 'INVOICE' as const, purchaseInvoiceId: r.purchaseInvoiceId, number: r.number, currency: r.currency,
        amount: Number(r.amount), appliedTotal: Number(r.appliedTotal),
        balance: Number(r.amount) - Number(r.appliedTotal), date: r.date,
      }))
      .filter((c) => c.balance > 0.01);

    const movCredits: OpenCreditItem[] = movRows
      .map((r) => ({
        source: 'MOVEMENT' as const, movementId: r.movementId, number: r.description ?? 'Crédito', currency: r.currency,
        amount: Number(r.amount), appliedTotal: Number(r.appliedTotal),
        balance: Number(r.amount) - Number(r.appliedTotal), date: r.createdAt,
      }))
      .filter((c) => c.balance > 0.01);

    return { debits, credits: [...ncCredits, ...movCredits] };
  }

  // Crea un ajuste de cuenta corriente: imputa los débitos/créditos seleccionados
  // (sin generar movimiento — ya están reflejados en el saldo agregado) y, si
  // `manualAmount` > 0, agrega un crédito sintético (condonación/diferencia) que
  // SÍ genera un único movimiento nuevo en el ledger.
  /** Imputaciones del proveedor, con el número de cada comprobante tocado. */
  async listCcAdjustments(supplierId: string, companyId: string, fiscalMode?: string): Promise<SupplierCcAdjustment[]> {
    // Las imputaciones viejas no tienen modo: cuentan como FORMAL.
    const modeFilter = fiscalMode
      ? Prisma.sql`AND COALESCE(a."fiscalMode", 'FORMAL') = ${fiscalMode}`
      : Prisma.empty;
    const headers = await prisma.$queryRaw<any[]>`
      SELECT a.*, u.name AS "userName"
      FROM "supplier_cc_adjustments" a
      LEFT JOIN "users" u ON u.id = a."userId"
      WHERE a."supplierId" = ${supplierId} AND a."companyId" = ${companyId}
        ${modeFilter}
      ORDER BY a."createdAt" DESC
    `;
    if (headers.length === 0) return [];
    const items = await prisma.$queryRaw<any[]>`
      SELECT it.*,
             COALESCE(pi.number, n.number, op.number, sam.description) AS "docNumber",
             COALESCE(pi.currency, sam.currency) AS "docCurrency",
             COALESCE(pi.type::text, CASE WHEN n.id IS NOT NULL THEN 'NOTA_INTERNA'
                                          WHEN op.id IS NOT NULL THEN 'PAGO_A_CUENTA' END) AS "docType"
      FROM "supplier_cc_adjustment_items" it
      LEFT JOIN "purchase_invoices" pi ON pi.id = it."purchaseInvoiceId"
      LEFT JOIN "supplier_account_movements" sam ON sam.id = it."movementId"
      LEFT JOIN "internal_notes" n ON n.id = sam."internalNoteId"
      LEFT JOIN "orden_pagos" op ON op.id = sam."ordenPagoId"
      WHERE it."adjustmentId" IN (${Prisma.join(headers.map((h) => h.id))})
    `;
    return headers.map((h) => ({ ...h, items: items.filter((i) => i.adjustmentId === h.id) }));
  }

  /**
   * Elimina una imputación como si nunca se hubiera hecho: borra sus ítems (los
   * saldos de facturas, NC, pagos a cuenta y notas internas salen de sumar esos
   * ítems, así que quedan liberados solos), borra el movimiento de la
   * diferencia manual corrigiendo el saldo corrido de los posteriores y
   * recalcula el estado de cada comprobante tocado.
   */
  async deleteCcAdjustment(adjustmentId: string, supplierId: string, companyId: string, fiscalMode?: string): Promise<SupplierCcAdjustment> {
    let deleted!: SupplierCcAdjustment;
    await prisma.$transaction(async (tx) => {
      const [header] = await tx.$queryRaw<any[]>`
        SELECT * FROM "supplier_cc_adjustments"
        WHERE id = ${adjustmentId} AND "supplierId" = ${supplierId} AND "companyId" = ${companyId}
        FOR UPDATE
      `;
      if (!header) throw new AppError('Imputación no encontrada', 404);
      if (fiscalMode && (header.fiscalMode ?? 'FORMAL') !== fiscalMode) throw new AppError('Imputación no encontrada', 404);
      const items = await tx.$queryRaw<any[]>`
        SELECT * FROM "supplier_cc_adjustment_items" WHERE "adjustmentId" = ${adjustmentId}
      `;

      const movements = await tx.$queryRaw<{ id: string; type: string; amount: any; currency: string; createdAt: Date }[]>`
        SELECT id, type, amount, currency, "createdAt" FROM "supplier_account_movements"
        WHERE "adjustmentId" = ${adjustmentId}
      `;
      for (const m of movements) {
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(hashtext(${`supplier_cc:${companyId}:${supplierId}:${m.currency}`})::bigint)
        `;
        const signed = m.type === 'DEBIT' ? Number(m.amount) : -Number(m.amount);
        await tx.$executeRaw`
          UPDATE "supplier_account_movements" SET balance = balance - ${signed}
          WHERE "supplierId" = ${supplierId} AND "companyId" = ${companyId} AND currency = ${m.currency}
            AND ("createdAt", id) > (${m.createdAt}, ${m.id})
        `;
        await tx.$executeRaw`DELETE FROM "supplier_account_movements" WHERE id = ${m.id}`;
      }

      await tx.$executeRaw`DELETE FROM "supplier_cc_adjustment_items" WHERE "adjustmentId" = ${adjustmentId}`;
      await tx.$executeRaw`DELETE FROM "supplier_cc_adjustments" WHERE id = ${adjustmentId}`;

      const invoiceIds = new Set<string>(items.map((i) => i.purchaseInvoiceId).filter(Boolean));
      for (const invoiceId of invoiceIds) {
        // Una factura anulada después de imputarla no se "reabre".
        const [inv] = await tx.$queryRaw<{ status: string }[]>`
          SELECT status FROM "purchase_invoices" WHERE id = ${invoiceId}
        `;
        if (inv && inv.status !== 'CANCELLED') await this._recalcPurchaseInvoicePaymentStatus(invoiceId, tx);
      }
      deleted = { ...header, items };
    }, { timeout: 30000 });
    return deleted;
  }

  async createCcAdjustment(input: CreateSupplierCcAdjustmentInput): Promise<SupplierCcAdjustment> {
    // En modo ARS los importes llegan en pesos: las sumas y el `manualAmount`
    // se validan en pesos, y cada ítem se convierte a la moneda de SU
    // comprobante recién al imputarlo (ver `toNative` dentro de la transacción).
    const inArs = input.amountCurrency === 'ARS';
    const rate = input.exchangeRate ?? 0;
    if (inArs && rate <= 0) {
      throw new AppError('Falta la cotización para imputar en pesos', 400);
    }

    const sumDebits = input.debits.reduce((s, d) => s + d.amount, 0);
    const sumExplicitCredits = input.credits.reduce((s, c) => s + c.amount, 0);
    const manualAmount = Math.max(0, input.manualAmount ?? 0);

    if (sumDebits <= 0 && sumExplicitCredits <= 0 && manualAmount <= 0) {
      throw new AppError('Seleccioná al menos un comprobante para imputar', 400);
    }
    const gap = sumDebits - sumExplicitCredits;
    if (sumExplicitCredits > 0 && gap < -0.01) {
      throw new AppError('Los créditos seleccionados superan lo que se cancela: usá solo la parte necesaria del crédito', 400);
    }
    if (manualAmount > gap + 0.01) {
      throw new AppError('El ajuste manual no puede superar la diferencia entre lo seleccionado', 400);
    }

    // Lo que se cancela de las facturas/ND es lo que cubren los créditos más la
    // diferencia manual, nunca más. Si el crédito no alcanza (p.ej. un pago a
    // cuenta de 5.000 contra una factura de 12.100), la factura recibe solo esos
    // 5.000 y queda PARTIALLY_PAID con su saldo pendiente. Antes se guardaba el
    // importe tildado completo y la factura quedaba PAID sin plata que la cubra.
    const coverage = Math.round((sumExplicitCredits + manualAmount) * 100) / 100;
    if (sumDebits > 0 && coverage <= 0) {
      throw new AppError('Seleccioná con qué se cancela: una NC, un pago a cuenta o un ajuste manual', 400);
    }
    if (sumDebits > coverage + 0.01) {
      // Se recorta en el orden en que llegaron: primero se cubre lo primero que
      // se tildó y la última factura absorbe el faltante.
      let left = coverage;
      input = {
        ...input,
        debits: input.debits
          .map((d) => {
            const use = Math.round(Math.max(0, Math.min(d.amount, left)) * 100) / 100;
            left = Math.round((left - use) * 100) / 100;
            return { ...d, amount: use };
          })
          .filter((d) => d.amount > 0),
      };
    }

    const adjustmentId = (await prisma.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`)[0].id;

    /**
     * Importe en pesos → moneda del comprobante. Si lo pedido cubre el saldo
     * completo (a menos de un centavo de diferencia por redondeo de la
     * cotización), se imputa el saldo exacto para que el comprobante quede
     * cerrado y no arrastre un residuo de centavos imposible de cancelar.
     */
    const toNative = (amountArs: number, item: { currency: string; balance: number }): number => {
      if (!inArs || item.currency === 'ARS') return amountArs;
      const balanceInArs = item.balance * rate;
      if (amountArs >= balanceInArs - 0.01) return item.balance;
      return Math.round((amountArs / rate) * 100) / 100;
    };

    // Se completa dentro de la transacción y define si el residuo es una
    // diferencia de cambio (monedas cruzadas) o un ajuste común.
    let mixesCurrencies = false;

    await prisma.$transaction(async (tx) => {
      // Revalida server-side contra el estado actual (no confía en lo que mandó el front)
      const open = await this.getOpenAccountItems(input.supplierId, input.companyId, tx);
      const debitKey = (d: { purchaseInvoiceId?: string; movementId?: string }) => d.purchaseInvoiceId ?? d.movementId ?? '';
      const debitMap = new Map(open.debits.map((d) => [debitKey(d), d]));
      const creditByInvoice = new Map(open.credits.filter((c) => c.source === 'INVOICE').map((c) => [c.purchaseInvoiceId!, c]));
      const creditByMovement = new Map(open.credits.filter((c) => c.source === 'MOVEMENT').map((c) => [c.movementId!, c]));

      // Importe efectivo a imputar por ítem, ya en la moneda del comprobante.
      const debitNative = new Map<string, number>();
      const creditNative = new Map<string, number>();
      const currenciesTouched = new Set<string>();

      for (const d of input.debits) {
        const found = debitMap.get(debitKey(d));
        if (!found) throw new AppError(`El débito ${debitKey(d)} no está pendiente`, 400);
        const native = toNative(d.amount, found);
        if (native > found.balance + 0.01) throw new AppError(`El monto supera el saldo pendiente de ${found.number}`, 400);
        debitNative.set(debitKey(d), native);
        currenciesTouched.add(found.currency);
      }
      for (const c of input.credits) {
        const key = c.purchaseInvoiceId ?? c.movementId;
        const found = c.purchaseInvoiceId ? creditByInvoice.get(c.purchaseInvoiceId) : c.movementId ? creditByMovement.get(c.movementId) : undefined;
        if (!found || !key) throw new AppError('Crédito no disponible', 400);
        const native = toNative(c.amount, found);
        if (native > found.balance + 0.01) throw new AppError(`El monto supera el saldo disponible de ${found.number}`, 400);
        creditNative.set(key, native);
        currenciesTouched.add(found.currency);
      }
      mixesCurrencies = currenciesTouched.size > 1;

      await tx.$executeRaw`
        INSERT INTO "supplier_cc_adjustments"
          ("id", "supplierId", "companyId", "fiscalMode", "currency", "manualAmount", "description", "userId")
        VALUES
          (${adjustmentId}, ${input.supplierId}, ${input.companyId}, ${input.fiscalMode ?? 'FORMAL'},
           ${input.currency}, ${manualAmount}, ${input.description ?? null}, ${input.userId})
      `;

      // Los ítems se guardan SIEMPRE en la moneda del comprobante: es lo que
      // consumen `getOpenAccountItems` y el recálculo de estado de la factura.
      for (const d of input.debits) {
        const itemId = (await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`)[0].id;
        const amount = debitNative.get(debitKey(d)) ?? d.amount;
        await tx.$executeRaw`
          INSERT INTO "supplier_cc_adjustment_items" ("id", "adjustmentId", "side", "purchaseInvoiceId", "movementId", "amount")
          VALUES (${itemId}, ${adjustmentId}, 'DEBIT', ${d.purchaseInvoiceId ?? null}, ${d.movementId ?? null}, ${amount})
        `;
      }
      for (const c of input.credits) {
        const itemId = (await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`)[0].id;
        const amount = creditNative.get(c.purchaseInvoiceId ?? c.movementId ?? '') ?? c.amount;
        await tx.$executeRaw`
          INSERT INTO "supplier_cc_adjustment_items" ("id", "adjustmentId", "side", "purchaseInvoiceId", "movementId", "amount")
          VALUES (${itemId}, ${adjustmentId}, 'CREDIT', ${c.purchaseInvoiceId ?? null}, ${c.movementId ?? null}, ${amount})
        `;
      }

      if (manualAmount > 0) {
        const itemId = (await tx.$queryRaw<{ id: string }[]>`SELECT gen_random_uuid()::text AS id`)[0].id;
        await tx.$executeRaw`
          INSERT INTO "supplier_cc_adjustment_items" ("id", "adjustmentId", "side", "amount")
          VALUES (${itemId}, ${adjustmentId}, 'CREDIT', ${manualAmount})
        `;
        // El residuo se registra en la moneda en la que se imputó (pesos en la
        // pantalla de cuenta corriente). Cuando la imputación cruzó monedas, ese
        // residuo es una diferencia de cambio y queda etiquetado como tal en el
        // extracto.
        const label = mixesCurrencies ? 'Diferencia de cambio' : 'Ajuste CC';
        const movement = await this.createSupplierMovement({
          supplierId: input.supplierId,
          type: 'CREDIT',
          amount: manualAmount,
          currency: input.currency,
          description: input.description ? `${label}: ${input.description}` : (mixesCurrencies ? 'Diferencia de cambio' : 'Ajuste de cuenta corriente'),
          companyId: input.companyId,
          fiscalMode: input.fiscalMode ?? 'FORMAL',
        }, tx);
        await tx.$executeRaw`
          UPDATE "supplier_account_movements" SET "adjustmentId" = ${adjustmentId} WHERE id = ${movement.id}
        `;
      }

      const touchedInvoiceIds = new Set<string>([
        ...input.debits.map((d) => d.purchaseInvoiceId).filter(Boolean) as string[],
        ...input.credits.map((c) => c.purchaseInvoiceId).filter(Boolean) as string[],
      ]);
      for (const invoiceId of touchedInvoiceIds) {
        await this._recalcPurchaseInvoicePaymentStatus(invoiceId, tx);
      }
    }, { timeout: 30000 });

    const header = (await prisma.$queryRaw<any[]>`SELECT * FROM "supplier_cc_adjustments" WHERE id = ${adjustmentId}`)[0];
    const items = await prisma.$queryRaw<any[]>`SELECT * FROM "supplier_cc_adjustment_items" WHERE "adjustmentId" = ${adjustmentId}`;
    return { ...header, items } as SupplierCcAdjustment;
  }
}
