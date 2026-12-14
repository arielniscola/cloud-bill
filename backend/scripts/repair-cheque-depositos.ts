/**
 * Reparación 2026-12-14: datos que dejó el depósito de cheques de cobranzas
 * antes del arreglo (ver ChequeDepositService).
 *
 *  1. Depósitos en caja de cheques de ventas de contado: creaban un CREDIT en la
 *     cuenta corriente del cliente («Depósito cheque REC-… en caja …») que le
 *     dejaba un saldo a favor inexistente. Ese movimiento también era el ingreso
 *     de la caja: se reemplaza por un ingreso de caja «Cheque depositado» con la
 *     misma fecha (la caja no cambia) y se quita de la cuenta corriente.
 *     Si el crédito ya se usó como saldo a favor en otro cobro, NO se toca: se
 *     lista para revisarlo a mano.
 *  2. Cheques que ya no están depositados (rechazados, devueltos, en cartera,
 *     egresados) con un depósito bancario sin revertir: débito en la cuenta.
 *  3. Lo mismo con depósitos en caja: egreso «Cheque rechazado».
 *
 * Uso:  npx ts-node --transpile-only scripts/repair-cheque-depositos.ts          (simula)
 *       npx ts-node --transpile-only scripts/repair-cheque-depositos.ts --apply  (aplica)
 */
import 'reflect-metadata';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../src/infrastructure/database/prisma';
import { allocateDocumentNumber } from '../src/infrastructure/database/DocumentSequence';

const DEPOSITED = ['DEPOSITED', 'CLEARED'];

export interface RepairReport {
  phantomCredits: string[];
  phantomCreditsSkipped: string[];
  bankReversals: string[];
  cashReversals: string[];
}

async function insertCashMovement(
  tx: Prisma.TransactionClient,
  m: { companyId: string; cashRegisterId: string; type: 'IN' | 'OUT'; concept: string; amount: Decimal; personName: string | null; notes: string; fiscalMode: string; createdAt?: Date },
) {
  const number = await allocateDocumentNumber('CASH_MOVEMENT', m.companyId, { tx });
  const createdAt = m.createdAt ?? new Date();
  await tx.$executeRaw`
    INSERT INTO cash_movements (
      id, "companyId", "cashRegisterId", number, type, concept, amount,
      "personName", notes, status, "fiscalMode", "createdAt", "updatedAt"
    ) VALUES (
      gen_random_uuid()::text, ${m.companyId}, ${m.cashRegisterId}, ${number}, ${m.type}, ${m.concept}, ${m.amount},
      ${m.personName}, ${m.notes}, 'ACTIVE', ${m.fiscalMode}, ${createdAt}, NOW()
    )
  `;
}

const label = (r: { reference: string | null; number: string }) =>
  r.reference ? `Cheque ${r.reference} · ${r.number}` : `Cheque ${r.number}`;

export async function repairChequeDepositos(apply: boolean): Promise<RepairReport> {
  const report: RepairReport = { phantomCredits: [], phantomCreditsSkipped: [], bankReversals: [], cashReversals: [] };

  // 1) Créditos falsos en la cuenta corriente.
  const phantoms = await prisma.$queryRaw<{
    id: string; currentAccountId: string; amount: Prisma.Decimal; createdAt: Date; cashRegisterId: string | null;
    reciboId: string; number: string; reference: string | null; companyId: string; fiscalMode: string; customerName: string | null;
  }[]>`
    SELECT m.id, m."currentAccountId", m.amount, m."createdAt", m."cashRegisterId",
           r.id AS "reciboId", r.number, r.reference, r."companyId", r."fiscalMode", c.name AS "customerName"
    FROM account_movements m
    JOIN recibos r ON r.id = m."reciboId"
    LEFT JOIN customers c ON c.id = r."customerId"
    WHERE m.type::text = 'CREDIT' AND r."paymentMethod" = 'CHECK'
      AND m.description LIKE 'Depósito cheque % en caja %'
    ORDER BY m."createdAt"
  `;
  for (const p of phantoms) {
    const [used] = await prisma.$queryRaw<{ number: string }[]>`
      SELECT number FROM recibos WHERE status = 'EMITTED' AND "creditMovementId" = ${p.id} LIMIT 1
    `;
    const line = `${p.number} ${label(p)} $${Number(p.amount)} — ${p.customerName ?? ''}`;
    if (used) { report.phantomCreditsSkipped.push(`${line} (usado como saldo a favor en ${used.number})`); continue; }
    report.phantomCredits.push(line);
    if (!apply) continue;
    await prisma.$transaction(async (tx) => {
      if (p.cashRegisterId) {
        await insertCashMovement(tx, {
          companyId: p.companyId, cashRegisterId: p.cashRegisterId, type: 'IN', concept: 'CHEQUE_DEPOSITADO',
          amount: new Decimal(p.amount), personName: p.customerName, notes: label(p), fiscalMode: p.fiscalMode,
          createdAt: p.createdAt,
        });
      }
      const signed = -Number(p.amount); // era un CREDIT
      await tx.$queryRaw`SELECT id FROM current_accounts WHERE id = ${p.currentAccountId} FOR UPDATE`;
      await tx.$executeRaw`UPDATE current_accounts SET balance = balance - ${signed}, "updatedAt" = NOW() WHERE id = ${p.currentAccountId}`;
      await tx.$executeRaw`
        UPDATE account_movements SET balance = balance - ${signed}
        WHERE "currentAccountId" = ${p.currentAccountId} AND ("createdAt", id) > (${p.createdAt}, ${p.id})
      `;
      await tx.$executeRaw`DELETE FROM account_movements WHERE id = ${p.id}`;
    });
  }

  // 2) Depósitos bancarios vigentes de cheques que ya no están depositados.
  const bank = await prisma.$queryRaw<{
    movementId: string; bankAccountId: string; amount: Prisma.Decimal; reciboId: string; number: string;
    reference: string | null; checkStatus: string | null; companyId: string; fiscalMode: string;
  }[]>`
    SELECT bm.id AS "movementId", bm."bankAccountId", bm.amount, r.id AS "reciboId", r.number, r.reference,
           r."checkStatus", r."companyId", r."fiscalMode"
    FROM bank_movements bm JOIN recibos r ON r.id = bm."reciboId"
    WHERE bm.type = 'CREDIT' AND r."paymentMethod" = 'CHECK'
      AND COALESCE(r."checkStatus", 'PENDING') NOT IN (${Prisma.join(DEPOSITED)})
  `;
  for (const b of bank) {
    report.bankReversals.push(`${b.number} ${label(b)} $${Number(b.amount)} (estado ${b.checkStatus ?? 'PENDING'})`);
    if (!apply) continue;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO bank_movements (id, "bankAccountId", type, amount, description, date, "companyId", "fiscalMode", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, ${b.bankAccountId}, 'DEBIT', ${b.amount}, ${`Rechazo ${label(b).replace(/^Cheque/, 'cheque')} (corrección)`},
                NOW(), ${b.companyId}, ${b.fiscalMode}, NOW(), NOW())
      `;
      await tx.$executeRaw`UPDATE bank_accounts SET balance = balance - ${b.amount}, "updatedAt" = NOW() WHERE id = ${b.bankAccountId}`;
      await tx.$executeRaw`UPDATE bank_movements SET "reciboId" = NULL, "updatedAt" = NOW() WHERE id = ${b.movementId}`;
    });
  }

  // 3) Depósitos en caja vigentes de cheques que ya no están depositados.
  const cash = await prisma.$queryRaw<{
    reciboId: string; cashRegisterId: string; amount: Prisma.Decimal; number: string; reference: string | null;
    checkStatus: string | null; companyId: string; fiscalMode: string; customerName: string | null;
  }[]>`
    SELECT r.id AS "reciboId", r."cashRegisterId", r.amount, r.number, r.reference, r."checkStatus",
           r."companyId", r."fiscalMode", c.name AS "customerName"
    FROM recibos r LEFT JOIN customers c ON c.id = r."customerId"
    WHERE r."paymentMethod" = 'CHECK' AND r."cashRegisterId" IS NOT NULL
      AND COALESCE(r."checkStatus", 'PENDING') NOT IN (${Prisma.join(DEPOSITED)})
  `;
  for (const c of cash) {
    report.cashReversals.push(`${c.number} ${label(c)} $${Number(c.amount)} (estado ${c.checkStatus ?? 'PENDING'})`);
    if (!apply) continue;
    await prisma.$transaction(async (tx) => {
      await insertCashMovement(tx, {
        companyId: c.companyId, cashRegisterId: c.cashRegisterId, type: 'OUT', concept: 'CHEQUE_RECHAZADO',
        amount: new Decimal(c.amount), personName: c.customerName, notes: `${label(c)} (corrección)`, fiscalMode: c.fiscalMode,
      });
      await tx.$executeRaw`UPDATE recibos SET "cashRegisterId" = NULL WHERE id = ${c.reciboId}`;
    });
  }

  return report;
}

if (require.main === module) {
  const apply = process.argv.includes('--apply');
  repairChequeDepositos(apply)
    .then((r) => {
      const show = (title: string, rows: string[]) => {
        console.log(`\n${title}: ${rows.length}`);
        for (const row of rows) console.log(`   ${row}`);
      };
      show('1) Créditos falsos en cuenta corriente (depósito en caja de contado)', r.phantomCredits);
      show('   NO se tocan (revisar a mano)', r.phantomCreditsSkipped);
      show('2) Depósitos bancarios sin revertir de cheques no depositados', r.bankReversals);
      show('3) Depósitos en caja sin revertir de cheques no depositados', r.cashReversals);
      console.log(apply ? '\nAplicado.' : '\nSimulación: no se cambió nada. Corré con --apply para aplicar.');
    })
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
