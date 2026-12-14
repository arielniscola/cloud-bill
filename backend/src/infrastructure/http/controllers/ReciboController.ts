import { Request, Response, NextFunction } from 'express';
import { container } from 'tsyringe';
import { IReciboRepository } from '../../../domain/repositories/IReciboRepository';
import { ICurrentAccountRepository } from '../../../domain/repositories/ICurrentAccountRepository';
import { IBudgetRepository } from '../../../domain/repositories/IBudgetRepository';
import { IOrdenPedidoRepository } from '../../../domain/repositories/IOrdenPedidoRepository';
import { IActivityLogRepository } from '../../../domain/repositories/IActivityLogRepository';
import { ICashRegisterRepository } from '../../../domain/repositories/ICashRegisterRepository';
import { NotFoundError, AppError } from '../../../shared/errors/AppError';
import { reciboQuerySchema, reciboCheckQuerySchema, updateCheckStatusSchema } from '../../../application/dtos/recibo.dto';
import { recordChequeBounceMovement, ChequeBounceResult } from '../../services/ChequeBounceService';
import prisma from '../../database/prisma';
import { depositReciboCheck, setReciboCheckStatus } from '../../services/ChequeDepositService';

/** Estados a los que puede pasar el cheque de un recibo (DEPOSITED solo depositando). */
const RECIBO_CHECK_TRANSITIONS: Record<string, string[]> = {
  PENDING:   ['RETURNED', 'BOUNCED'],
  DEPOSITED: ['CLEARED', 'BOUNCED'],
  CLEARED:   [],
  BOUNCED:   ['PENDING'],
  RETURNED:  ['PENDING'],
};
const CHECK_STATUS_LABELS: Record<string, string> = {
  PENDING: 'En cartera', DEPOSITED: 'Depositado', CLEARED: 'Acreditado',
  BOUNCED: 'Rechazado', RETURNED: 'Devuelto', EGRESADO: 'Egresado',
};
import { recalcInvoiceStatus, reverseReciboMovements } from '../../services/CustomerSettlementService';

export class ReciboController {
  async findAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const repo = container.resolve<IReciboRepository>('ReciboRepository');
      const query = reciboQuerySchema.parse(req.query);

      const result = await repo.findAll(
        { page: query.page, limit: query.limit },
        {
          invoiceId: query.invoiceId,
          budgetId: query.budgetId,
          ordenPedidoId: (query as any).ordenPedidoId,
          customerId: query.customerId,
          status: query.status,
          paymentMethod: query.paymentMethod,
          companyId: req.companyId,
          fiscalMode: req.fiscalMode,
          dateFrom: query.dateFrom ? new Date(query.dateFrom) : undefined,
          dateTo: query.dateTo ? new Date(query.dateTo) : undefined,
        }
      );

      res.json({ status: 'success', ...result });
    } catch (error) {
      next(error);
    }
  }

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const repo = container.resolve<IReciboRepository>('ReciboRepository');
      const recibo = await repo.findById(req.params.id, req.companyId);
      if (!recibo) throw new NotFoundError('Recibo');

      res.json({ status: 'success', data: recibo });
    } catch (error) {
      next(error);
    }
  }

  async findChecks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const repo = container.resolve<IReciboRepository>('ReciboRepository');
      const query = reciboCheckQuerySchema.parse(req.query);

      const result = await repo.findChecks(
        { page: query.page, limit: query.limit },
        {
          customerId: query.customerId,
          checkStatus: query.checkStatus,
          dueDateFrom: query.dueDateFrom ? new Date(query.dueDateFrom) : undefined,
          dueDateTo: query.dueDateTo ? new Date(query.dueDateTo) : undefined,
          dateFrom: query.dateFrom ? new Date(query.dateFrom) : undefined,
          dateTo: query.dateTo ? new Date(query.dateTo) : undefined,
          search: query.search || undefined,
          companyId: req.companyId,
        } as any
      );

      res.json({ status: 'success', ...result });
    } catch (error) {
      next(error);
    }
  }

  async updateCheckStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const repo = container.resolve<IReciboRepository>('ReciboRepository');
      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');

      const recibo = await repo.findById(req.params.id, req.companyId);
      if (!recibo) throw new NotFoundError('Recibo');
      if (recibo.paymentMethod !== 'CHECK') throw new AppError('Solo se puede cambiar el estado de cheques', 400);
      if (recibo.status === 'CANCELLED') throw new AppError('El recibo está cancelado', 400);

      if ((recibo as any).checkStatus === 'EGRESADO') throw new AppError('El cheque fue egresado de cartera: anulá el egreso para volver a operarlo', 400);
      const oldStatus = (recibo as any).checkStatus ?? null;
      const { checkStatus, bounceMode } = updateCheckStatusSchema.parse(req.body);

      // Depositar mueve plata (banco o caja): va por sus endpoints, no por acá.
      if (checkStatus === 'DEPOSITED') {
        throw new AppError('Para depositar el cheque elegí la cuenta bancaria o la caja (botón Depositar)', 400);
      }
      const from = oldStatus ?? 'PENDING';
      if (!(RECIBO_CHECK_TRANSITIONS[from] ?? []).includes(checkStatus)) {
        const label = (s: string) => CHECK_STATUS_LABELS[s] ?? s;
        const allowed = (RECIBO_CHECK_TRANSITIONS[from] ?? []).map(label).join(', ');
        throw new AppError(
          `Transición de estado inválida (${label(from)} → ${label(checkStatus)}).${allowed ? ` Desde ${label(from)} solo se puede pasar a: ${allowed}.` : ` ${label(from)} es un estado final.`}`,
          400
        );
      }

      // Débito al cliente cuando el cheque de cobranza se rechaza (nota interna o
      // Nota de Débito, a elección del usuario) y reversión si vuelve atrás.
      // Antes del cambio de estado: si falla, el cheque queda como estaba.
      const enteringBounced = checkStatus === 'BOUNCED' && oldStatus !== 'BOUNCED';
      const leavingBounced  = oldStatus === 'BOUNCED' && checkStatus !== 'BOUNCED';
      let bounce: ChequeBounceResult | null = null;
      if ((enteringBounced || leavingBounced) && (recibo as any).customerId) {
        bounce = await recordChequeBounceMovement({
          customerId:   (recibo as any).customerId,
          amount:       Number((recibo as any).amount),
          currency:     (recibo as any).currency ?? 'ARS',
          exchangeRate: Number((recibo as any).exchangeRate ?? 1),
          reference:    (recibo as any).reference || recibo.number,
          direction:    enteringBounced ? 'DEBIT' : 'CREDIT',
          companyId:    req.companyId!,
          userId:       req.user!.userId,
          fiscalMode:   (recibo as any).fiscalMode ?? req.fiscalMode,
          mode:         bounceMode ?? 'INTERNAL_NOTE',
        });
      }

      // Si el cheque ya estaba depositado, el rechazo devuelve el importe al
      // banco o a la caja donde se depositó.
      await setReciboCheckStatus({
        reciboId: req.params.id, companyId: req.companyId!, userId: req.user!.userId,
        fromStatus: oldStatus, toStatus: checkStatus,
      });
      const updated = await repo.findById(req.params.id, req.companyId);

      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'UPDATE',
        entity: 'Recibo',
        entityId: recibo.id,
        description: enteringBounced
          ? `Cheque ${recibo.number} rechazado — ${bounce?.kind === 'SALES_DEBIT_NOTE' ? `Nota de Débito ${bounce.number}` : 'débito interno'} al cliente`
          : `Cheque ${recibo.number} actualizado a estado ${checkStatus}`,
      });

      res.json({ status: 'success', data: updated, bounce });
    } catch (error) {
      next(error);
    }
  }

  /** Deposita en una caja un cheque en cartera: ingreso en la caja, sin tocar la cuenta corriente. */
  async depositCheckToCash(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reciboRepo = container.resolve<IReciboRepository>('ReciboRepository');
      const logRepo    = container.resolve<IActivityLogRepository>('ActivityLogRepository');
      const { cashRegisterId } = req.body as { cashRegisterId?: string };
      if (!cashRegisterId) throw new AppError('Elegí la caja', 400);

      const result = await depositReciboCheck({
        reciboId: req.params.id, companyId: req.companyId!, userId: req.user!.userId,
        destination: { cashRegisterId },
      });

      await logRepo.create({
        userId:      req.user!.userId,
        action:      'UPDATE',
        entity:      'Recibo',
        entityId:    req.params.id,
        description: `Cheque ${result.number} depositado en caja ${result.destinationName}`,
      });

      const updated = await reciboRepo.findById(req.params.id, req.companyId);
      res.json({ status: 'success', data: updated });
    } catch (error) { next(error); }
  }

  async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reciboRepo = container.resolve<IReciboRepository>('ReciboRepository');
      const budgetRepo = container.resolve<IBudgetRepository>('BudgetRepository');
      const opRepo = container.resolve<IOrdenPedidoRepository>('OrdenPedidoRepository');
      const activityLogRepo = container.resolve<IActivityLogRepository>('ActivityLogRepository');

      const recibo = await reciboRepo.findById(req.params.id, req.companyId);
      if (!recibo) throw new NotFoundError('Recibo');

      if (recibo.status === 'CANCELLED') {
        throw new AppError('El recibo ya está cancelado', 400);
      }

      // Un pago a cuenta que ya se aplicó a facturas (recibos de compensación)
      // no se puede anular: esas facturas quedarían cobradas con plata que no entró.
      const [usedAsCredit] = await prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(*)::int AS n FROM "recibos" rc
        JOIN "account_movements" m ON m.id = rc."creditMovementId"
        WHERE m."reciboId" = ${recibo.id} AND rc.status = 'EMITTED'
      `;
      if (usedAsCredit && usedAsCredit.n > 0) {
        throw new AppError('Este pago a cuenta ya se aplicó a facturas. Anulá primero los recibos de compensación que lo usan.', 400);
      }

      const [extra] = await prisma.$queryRaw<{ creditInvoiceId: string | null }[]>`
        SELECT "creditInvoiceId" FROM "recibos" WHERE id = ${recibo.id}
      `;
      const bankMovements = await prisma.$queryRaw<{ id: string; bankAccountId: string; type: string; amount: any; description: string | null }[]>`
        SELECT id, "bankAccountId", type::text AS type, amount, description FROM "bank_movements" WHERE "reciboId" = ${recibo.id}
      `;

      // Reversa de cuenta corriente (cobro + descuento/recargo) + banco + estado
      // del recibo + estados de lo que tocaba (factura, NC aplicada/devuelta y su
      // stock): todo o nada.
      let cancelled!: Awaited<ReturnType<IReciboRepository['cancel']>>;
      await prisma.$transaction(async (tx) => {
        await reverseReciboMovements(recibo, tx);

        // La transferencia había movido la cuenta bancaria: vuelve.
        for (const bm of bankMovements) {
          const reverseType = bm.type === 'CREDIT' ? 'DEBIT' : 'CREDIT';
          await (tx as any).bankMovement.create({
            data: {
              bankAccountId: bm.bankAccountId,
              type: reverseType,
              amount: Number(bm.amount),
              description: `Anulación recibo ${recibo.number}${bm.description ? ` - ${bm.description}` : ''}`,
              companyId: req.companyId,
            },
          });
          const signed = bm.type === 'CREDIT' ? -Number(bm.amount) : Number(bm.amount);
          await tx.$executeRaw`
            UPDATE "bank_accounts" SET balance = balance + ${signed}, "updatedAt" = NOW() WHERE id = ${bm.bankAccountId}
          `;
        }

        cancelled = await reciboRepo.cancel(recibo.id, tx);

        // Factura cobrada (o NC devuelta: la mercadería vuelve a salir si la NC
        // deja de estar totalmente consumida) y NC aplicada por compensación.
        if (recibo.invoiceId) await recalcInvoiceStatus(recibo.invoiceId, tx, req.user!.userId);
        if (extra?.creditInvoiceId) await recalcInvoiceStatus(extra.creditInvoiceId, tx, req.user!.userId);
      }, { timeout: 30000 });

      // Recalculate budget status
      if (recibo.budgetId) {
        await this._recalculateBudgetStatus(recibo.budgetId, budgetRepo, req.companyId);
      }

      // Recalculate orden pedido status
      if ((recibo as any).ordenPedidoId) {
        await this._recalculateOrdenPedidoStatus((recibo as any).ordenPedidoId, opRepo, req.companyId);
      }

      await activityLogRepo.create({
        userId: req.user!.userId,
        action: 'CANCEL',
        entity: 'Recibo',
        entityId: recibo.id,
        description: `Recibo ${recibo.number} cancelado`,
      });

      res.json({ status: 'success', data: cancelled });
    } catch (error) {
      next(error);
    }
  }

  private async _recalculateOrdenPedidoStatus(
    ordenPedidoId: string,
    opRepo: IOrdenPedidoRepository,
    companyId?: string
  ): Promise<void> {
    const op = await opRepo.findById(ordenPedidoId, companyId);
    if (!op || op.status === 'CANCELLED' || op.status === 'CONVERTED') return;

    const activeRecibos = await prisma.recibo.findMany({
      where: { ordenPedidoId, status: 'EMITTED' } as any,
    });

    const paidAmount = activeRecibos.reduce(
      (sum: number, r: any) => sum + Number(r.amount),
      0
    );
    const total = Number(op.total);

    let newStatus: string;
    if (paidAmount >= total) {
      newStatus = 'PAID';
    } else if (paidAmount > 0) {
      newStatus = 'PARTIALLY_PAID';
    } else {
      newStatus = op.status === 'PAID' || op.status === 'PARTIALLY_PAID'
        ? 'CONFIRMED'
        : op.status;
    }

    await opRepo.update(ordenPedidoId, { status: newStatus as any });
  }

  private async _recalculateBudgetStatus(
    budgetId: string,
    budgetRepo: IBudgetRepository,
    companyId?: string
  ): Promise<void> {
    const budget = await budgetRepo.findById(budgetId, companyId);
    if (!budget || budget.status === 'CONVERTED' || budget.status === 'REJECTED') return;

    const activeRecibos = await prisma.recibo.findMany({
      where: { budgetId, status: 'EMITTED' },
    });

    const paidAmount = activeRecibos.reduce(
      (sum: number, r: any) => sum + Number(r.amount),
      0
    );
    const total = Number(budget.total);

    let newStatus: string;
    if (paidAmount >= total) {
      newStatus = 'PAID';
    } else if (paidAmount > 0) {
      newStatus = 'PARTIALLY_PAID';
    } else {
      newStatus = budget.status === 'PAID' || budget.status === 'PARTIALLY_PAID'
        ? 'ACCEPTED'
        : budget.status;
    }

    await budgetRepo.update(budgetId, { status: newStatus as any });
  }
}
