import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../database/prisma';
import { allocateDocumentNumber } from '../database/DocumentSequence';
import { AppError, NotFoundError } from '../../shared/errors/AppError';

/**
 * Depósito de cheques recibidos en cobranzas (recibos con CHECK) y su reversión
 * cuando el cheque se rechaza.
 *
 * - En banco: un CREDIT en la cuenta (bank_movements.reciboId) y el saldo.
 * - En caja: un ingreso en cash_movements (concepto CHEQUE_DEPOSITADO) y el
 *   recibo queda con cashRegisterId. Antes se usaba el movimiento de cuenta
 *   corriente del recibo, y en ventas de contado se creaba un crédito nuevo en
 *   la CC del cliente (un saldo a favor que no existía).
 *
 * Solo se deposita un cheque en cartera: el estado se toma con FOR UPDATE, así
 * dos depósitos simultáneos no acreditan dos veces.
 */

type Destination = { bankAccountId: string } | { cashRegisterId: string };

interface LockedRecibo {
  id: string;
  number: string;
  amount: Prisma.Decimal;
  paymentMethod: string;
  status: string;
  checkStatus: string | null;
  reference: string | null;
  cashRegisterId: string | null;
  fiscalMode: string | null;
  customerName: string | null;
}

const NOT_DEPOSITABLE: Record<string, string> = {
  DEPOSITED: 'El cheque ya fue depositado',
  CLEARED:   'El cheque ya fue acreditado',
  BOUNCED:   'El cheque está rechazado: volvelo a cartera antes de depositarlo',
  RETURNED:  'El cheque fue devuelto al cliente: volvelo a cartera antes de depositarlo',
  EGRESADO:  'El cheque fue egresado de cartera: anulá el egreso para volver a operarlo',
  ENDOSADO:  'El cheque fue endosado a un proveedor',
};

async function lockRecibo(tx: Prisma.TransactionClient, reciboId: string, companyId: string): Promise<LockedRecibo> {
  const [r] = await tx.$queryRaw<LockedRecibo[]>`
    SELECT r.id, r.number, r.amount, r."paymentMethod", r.status, r."checkStatus", r.reference,
           r."cashRegisterId", r."fiscalMode", c.name AS "customerName"
    FROM recibos r
    LEFT JOIN customers c ON c.id = r."customerId"
    WHERE r.id = ${reciboId} AND r."companyId" = ${companyId}
    FOR UPDATE OF r
  `;
  if (!r) throw new NotFoundError('Recibo');
  return r;
}

/** «cheque 0007-0285-00045871 · REC-2026-00000008» (con mayúscula inicial si `cap`). */
const chequeLabel = (r: LockedRecibo, cap = true) =>
  `${cap ? 'Cheque' : 'cheque'} ${r.reference ? `${r.reference} · ${r.number}` : r.number}`;

/** Deposita en una cuenta bancaria o en una caja un cheque en cartera. */
export async function depositReciboCheck(params: {
  reciboId: string;
  companyId: string;
  userId: string;
  destination: Destination;
}): Promise<{ number: string; destinationName: string }> {
  const { reciboId, companyId, userId, destination } = params;
  return prisma.$transaction(async (tx) => {
    const r = await lockRecibo(tx, reciboId, companyId);
    if (r.paymentMethod !== 'CHECK') throw new AppError('El recibo no es de tipo cheque', 400);
    if (r.status === 'CANCELLED') throw new AppError('El recibo está cancelado', 400);
    const current = r.checkStatus ?? 'PENDING';
    if (current !== 'PENDING') {
      throw new AppError(NOT_DEPOSITABLE[current] ?? 'Solo se puede depositar un cheque en cartera', 400);
    }
    const amount = new Decimal(r.amount);
    const fiscalMode = r.fiscalMode ?? 'FORMAL';

    let destinationName: string;
    if ('bankAccountId' in destination) {
      const [account] = await tx.$queryRaw<{ name: string; isActive: boolean }[]>`
        SELECT name, "isActive" FROM bank_accounts
        WHERE id = ${destination.bankAccountId} AND "companyId" = ${companyId}
        FOR UPDATE
      `;
      if (!account) throw new NotFoundError('Cuenta bancaria');
      if (!account.isActive) throw new AppError('La cuenta bancaria está inactiva', 400);
      await tx.$executeRaw`
        INSERT INTO bank_movements (
          id, "bankAccountId", type, amount, description, date, "reciboId", "companyId", "fiscalMode", "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid()::text, ${destination.bankAccountId}, 'CREDIT', ${amount},
          ${`Depósito ${chequeLabel(r, false)}`}, NOW(), ${r.id}, ${companyId}, ${fiscalMode}, NOW(), NOW()
        )
      `;
      await tx.$executeRaw`
        UPDATE bank_accounts SET balance = balance + ${amount}, "updatedAt" = NOW()
        WHERE id = ${destination.bankAccountId}
      `;
      destinationName = account.name;
    } else {
      const [register] = await tx.$queryRaw<{ name: string; isActive: boolean }[]>`
        SELECT name, "isActive" FROM cash_registers
        WHERE id = ${destination.cashRegisterId} AND "companyId" = ${companyId}
      `;
      if (!register) throw new NotFoundError('Caja');
      if (!register.isActive) throw new AppError('La caja está inactiva', 400);
      await insertCashMovement(tx, {
        companyId, cashRegisterId: destination.cashRegisterId, type: 'IN', concept: 'CHEQUE_DEPOSITADO',
        amount, personName: r.customerName, notes: chequeLabel(r), userId, fiscalMode,
      });
      await tx.$executeRaw`
        UPDATE recibos SET "cashRegisterId" = ${destination.cashRegisterId} WHERE id = ${r.id}
      `;
      destinationName = register.name;
    }

    await tx.$executeRaw`
      UPDATE recibos SET "checkStatus" = 'DEPOSITED', "updatedAt" = NOW() WHERE id = ${r.id}
    `;
    return { number: r.number, destinationName };
  });
}

/**
 * Cambia el estado del cheque de un recibo (sin pasar por los depósitos) y, si
 * se rechaza un cheque ya depositado, devuelve el importe: débito en la cuenta
 * bancaria donde se acreditó o egreso en la caja. Toma el recibo con FOR UPDATE
 * y vuelve a validar el estado de origen.
 */
export async function setReciboCheckStatus(params: {
  reciboId: string;
  companyId: string;
  userId: string;
  fromStatus: string | null;
  toStatus: string;
}): Promise<{ reversed: 'BANK' | 'CASH' | null }> {
  const { reciboId, companyId, userId, fromStatus, toStatus } = params;
  return prisma.$transaction(async (tx) => {
    const r = await lockRecibo(tx, reciboId, companyId);
    if ((r.checkStatus ?? null) !== (fromStatus ?? null)) {
      throw new AppError('El cheque cambió de estado mientras tanto: actualizá la pantalla y volvé a intentar', 409);
    }

    let reversed: 'BANK' | 'CASH' | null = null;
    const wasDeposited = fromStatus === 'DEPOSITED' || fromStatus === 'CLEARED';
    if (toStatus === 'BOUNCED' && wasDeposited) {
      const amount = new Decimal(r.amount);
      const fiscalMode = r.fiscalMode ?? 'FORMAL';
      const [bankDeposit] = await tx.$queryRaw<{ id: string; bankAccountId: string }[]>`
        SELECT id, "bankAccountId" FROM bank_movements
        WHERE "reciboId" = ${r.id} AND type = 'CREDIT' AND "companyId" = ${companyId}
        LIMIT 1
      `;
      if (bankDeposit) {
        await tx.$executeRaw`
          INSERT INTO bank_movements (
            id, "bankAccountId", type, amount, description, date, "companyId", "fiscalMode", "createdAt", "updatedAt"
          ) VALUES (
            gen_random_uuid()::text, ${bankDeposit.bankAccountId}, 'DEBIT', ${amount},
            ${`Rechazo ${chequeLabel(r, false)}`}, NOW(), ${companyId}, ${fiscalMode}, NOW(), NOW()
          )
        `;
        await tx.$executeRaw`
          UPDATE bank_accounts SET balance = balance - ${amount}, "updatedAt" = NOW()
          WHERE id = ${bankDeposit.bankAccountId}
        `;
        // El recibo se libera del depósito revertido (reciboId es único en
        // bank_movements): si el cheque vuelve a cartera se puede depositar otra vez.
        await tx.$executeRaw`UPDATE bank_movements SET "reciboId" = NULL, "updatedAt" = NOW() WHERE id = ${bankDeposit.id}`;
        reversed = 'BANK';
      } else if (r.cashRegisterId) {
        await insertCashMovement(tx, {
          companyId, cashRegisterId: r.cashRegisterId, type: 'OUT', concept: 'CHEQUE_RECHAZADO',
          amount, personName: r.customerName, notes: chequeLabel(r), userId, fiscalMode,
        });
        await tx.$executeRaw`UPDATE recibos SET "cashRegisterId" = NULL WHERE id = ${r.id}`;
        reversed = 'CASH';
      }
    }

    await tx.$executeRaw`
      UPDATE recibos SET "checkStatus" = ${toStatus}, "updatedAt" = NOW() WHERE id = ${r.id}
    `;
    return { reversed };
  });
}

async function insertCashMovement(
  tx: Prisma.TransactionClient,
  m: {
    companyId: string; cashRegisterId: string; type: 'IN' | 'OUT'; concept: string; amount: Decimal;
    personName: string | null; notes: string; userId: string; fiscalMode: string;
  }
): Promise<void> {
  const number = await allocateDocumentNumber('CASH_MOVEMENT', m.companyId, { tx });
  await tx.$executeRaw`
    INSERT INTO cash_movements (
      id, "companyId", "cashRegisterId", number, type, concept, amount,
      "personName", notes, status, "userId", "fiscalMode", "createdAt", "updatedAt"
    ) VALUES (
      gen_random_uuid()::text, ${m.companyId}, ${m.cashRegisterId}, ${number}, ${m.type}, ${m.concept}, ${m.amount},
      ${m.personName}, ${m.notes}, 'ACTIVE', ${m.userId}, ${m.fiscalMode}, NOW(), NOW()
    )
  `;
}

/** Conceptos de caja que genera el sistema al operar cheques: no se anulan a mano. */
export const CHEQUE_CASH_CONCEPTS = ['CHEQUE_DEPOSITADO', 'CHEQUE_RECHAZADO'];
