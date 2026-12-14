import 'reflect-metadata';
import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';
import { PrismaCurrentAccountRepository } from '../../src/infrastructure/database/repositories/PrismaCurrentAccountRepository';
import { repairChequeDepositos } from '../../scripts/repair-cheque-depositos';

/**
 * Script de reparación de depósitos de cheques hechos con el código anterior:
 * se reproducen los datos que dejaba y se comprueba que el script los corrige.
 */
describe('Reparación de depósitos de cheques (datos viejos)', () => {
  const A = ADMIN_A;
  const tag = Date.now().toString().slice(-6);
  let bankId: string;
  let cashId: string;

  async function chequeCobrado(saleCondition: 'CONTADO' | 'CUENTA_CORRIENTE', n: string) {
    const product = await api.post('/api/products').set(auth(A)).send({ sku: `REP-${tag}-${n}`, name: 'Servicio reparación (test)', cost: 0, price: 1000, taxRate: 21, trackStock: false });
    const customer = await api.post('/api/customers').set(auth(A)).send({ name: `Cliente reparación ${tag} ${n}`, saleCondition });
    const inv = await api.post('/api/invoices').set(auth(A)).send({
      type: 'FACTURA_B', customerId: customer.body.data.id, saleCondition,
      items: [{ productId: product.body.data.id, quantity: 1, unitPrice: 1000, taxRate: 21 }],
    });
    expectStatus(inv, 201);
    expectStatus(await api.patch(`/api/invoices/${inv.body.data.id}/status`).set(auth(A)).send({ status: 'ISSUED' }), 200);
    const pay = await api.post(`/api/invoices/${inv.body.data.id}/pay`).set(auth(A)).send({
      amount: 1210, paymentMethod: 'CHECK', reference: `0007-0001-${tag}${n}`, bank: 'Banco Galicia', checkDueDate: '2099-12-31',
    });
    expect([200, 201]).toContain(pay.status);
    return { reciboId: pay.body.recibo.id as string, customerId: customer.body.data.id as string };
  }
  const bankBalance = async () =>
    Number((await prisma.$queryRaw<{ balance: unknown }[]>`SELECT balance FROM bank_accounts WHERE id = ${bankId}`)[0].balance);
  const cajaNeta = async () => {
    const res = await api.get(`/api/cash-registers/${cashId}/movements`).query({ limit: 100 }).set(auth(A));
    return (res.body.data as Array<{ type: string; amount: string }>)
      .reduce((acc, m) => acc + (m.type === 'CREDIT' ? 1 : -1) * Number(m.amount), 0);
  };
  const ccBalance = async (customerId: string) =>
    Number((await prisma.$queryRaw<{ balance: unknown }[]>`SELECT COALESCE(SUM(balance), 0) AS balance FROM current_accounts WHERE "customerId" = ${customerId}`)[0].balance);

  beforeAll(async () => {
    const bank = await api.post('/api/banks').set(auth(A)).send({ name: `Cuenta reparación ${tag}`, bank: 'Banco Nación', accountNumber: tag, currency: 'ARS' });
    bankId = bank.body.data.id;
    const cr = await api.post('/api/cash-registers').set(auth(A)).send({ name: `Caja reparación ${tag}` });
    cashId = cr.body.data.id;
  });

  it('corrige crédito falso en CC, depósito bancario y depósito en caja sin revertir', async () => {
    // a) Contado depositado en caja con el código viejo: crédito en la CC con caja.
    const a = await chequeCobrado('CONTADO', 'A');
    const repo = new PrismaCurrentAccountRepository();
    const account = (await repo.findByCustomerId(a.customerId, 'ARS' as any, 'FORMAL'))
      ?? (await repo.createForCustomer(a.customerId, 'ARS' as any, undefined, 'FORMAL'));
    const mov = await repo.addMovement({
      currentAccountId: account.id, type: 'CREDIT', amount: 1210,
      description: 'Depósito cheque REC-X en caja Caja reparación', cashRegisterId: cashId,
    } as any);
    await prisma.$executeRaw`UPDATE account_movements SET "reciboId" = ${a.reciboId} WHERE id = ${mov.id}`;
    await prisma.$executeRaw`UPDATE recibos SET "cashRegisterId" = ${cashId}, "checkStatus" = 'DEPOSITED' WHERE id = ${a.reciboId}`;
    expect(await ccBalance(a.customerId)).toBe(-1210);
    const cajaAntes = await cajaNeta();

    // b) Depositado en banco y rechazado con el código viejo: el crédito quedó.
    const b = await chequeCobrado('CUENTA_CORRIENTE', 'B');
    await prisma.$executeRaw`
      INSERT INTO bank_movements (id, "bankAccountId", type, amount, description, date, "reciboId", "companyId", "fiscalMode", "createdAt", "updatedAt")
      SELECT gen_random_uuid()::text, ${bankId}, 'CREDIT', 1210, 'Depósito cheque viejo', NOW(), ${b.reciboId}, "companyId", 'FORMAL', NOW(), NOW()
      FROM bank_accounts WHERE id = ${bankId}`;
    await prisma.$executeRaw`UPDATE bank_accounts SET balance = balance + 1210 WHERE id = ${bankId}`;
    await prisma.$executeRaw`UPDATE recibos SET "checkStatus" = 'BOUNCED' WHERE id = ${b.reciboId}`;
    const bancoAntes = await bankBalance();

    // c) Depositado en caja y rechazado con el código viejo.
    const c = await chequeCobrado('CUENTA_CORRIENTE', 'C');
    await prisma.$executeRaw`UPDATE recibos SET "cashRegisterId" = ${cashId}, "checkStatus" = 'BOUNCED' WHERE id = ${c.reciboId}`;

    const dry = await repairChequeDepositos(false);
    expect(dry.phantomCredits.some((l) => l.includes('Cliente reparación') || l.startsWith('REC-'))).toBe(true);
    expect(await ccBalance(a.customerId)).toBe(-1210); // la simulación no cambia nada

    await repairChequeDepositos(true);
    expect(await ccBalance(a.customerId)).toBe(0);
    expect(await bankBalance()).toBe(bancoAntes - 1210);
    // La caja: el ingreso de (a) se conserva como movimiento de caja; (c) sale.
    expect(await cajaNeta()).toBe(cajaAntes - 1210);

    // Correr otra vez no encuentra nada.
    const again = await repairChequeDepositos(false);
    expect(again.bankReversals.filter((l) => l.includes(tag))).toEqual([]);
    expect(again.cashReversals.filter((l) => l.includes(tag))).toEqual([]);
    expect(again.phantomCredits.length).toBe(0);
  });
});
