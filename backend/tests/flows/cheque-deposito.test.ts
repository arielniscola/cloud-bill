import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';

/**
 * Depósito de cheques de cobranzas y rechazo posterior:
 * - solo se deposita un cheque en cartera (no dos veces);
 * - si un cheque depositado se rechaza, el importe sale del banco o de la caja
 *   donde se depositó;
 * - depositar en caja no toca la cuenta corriente del cliente (antes, en ventas
 *   de contado, creaba un crédito que le dejaba un saldo a favor inexistente).
 */
describe('Flujo crítico: depósito y rechazo de cheques de cobranzas', () => {
  const A = ADMIN_A;
  const tag = Date.now().toString().slice(-6);
  let bankId: string;
  let cashId: string;

  async function chequeCobrado(saleCondition: 'CONTADO' | 'CUENTA_CORRIENTE', n: string) {
    const product = await api.post('/api/products').set(auth(A)).send({ sku: `DEP-${tag}-${n}`, name: 'Servicio depósito (test)', cost: 0, price: 1000, taxRate: 21, trackStock: false });
    expectStatus(product, 201);
    const customer = await api.post('/api/customers').set(auth(A)).send({ name: `Cliente depósito ${tag} ${n}`, saleCondition });
    expectStatus(customer, 201);
    const inv = await api.post('/api/invoices').set(auth(A)).send({
      type: 'FACTURA_B', customerId: customer.body.data.id, saleCondition,
      items: [{ productId: product.body.data.id, quantity: 1, unitPrice: 1000, taxRate: 21 }],
    });
    expectStatus(inv, 201);
    expectStatus(await api.patch(`/api/invoices/${inv.body.data.id}/status`).set(auth(A)).send({ status: 'ISSUED' }), 200);
    const pay = await api.post(`/api/invoices/${inv.body.data.id}/pay`).set(auth(A)).send({
      amount: 1210, paymentMethod: 'CHECK', reference: `285-002-${tag}${n}`, bank: 'Banco Galicia', checkDueDate: '2099-12-31',
    });
    expect([200, 201]).toContain(pay.status);
    return { reciboId: pay.body.recibo.id as string, customerId: customer.body.data.id as string };
  }
  const bankBalance = async () =>
    Number((await prisma.$queryRaw<{ balance: unknown }[]>`SELECT balance FROM bank_accounts WHERE id = ${bankId}`)[0].balance);
  const checkStatus = async (reciboId: string) =>
    (await prisma.$queryRaw<{ checkStatus: string }[]>`SELECT "checkStatus" FROM recibos WHERE id = ${reciboId}`)[0].checkStatus;
  const cajaNeta = async () => {
    const res = await api.get(`/api/cash-registers/${cashId}/movements`).query({ limit: 100 }).set(auth(A));
    expectStatus(res, 200);
    return (res.body.data as Array<{ type: string; amount: string }>)
      .reduce((acc, m) => acc + (m.type === 'CREDIT' ? 1 : -1) * Number(m.amount), 0);
  };
  const ccMovs = async (customerId: string) => prisma.$queryRaw<{ type: string; amount: unknown }[]>`
    SELECT am.type, am.amount FROM account_movements am
    JOIN current_accounts ca ON ca.id = am."currentAccountId" WHERE ca."customerId" = ${customerId}`;
  const setStatus = (reciboId: string, checkStatus: string) =>
    api.patch(`/api/recibos/${reciboId}/check-status`).set(auth(A)).send({ checkStatus });

  beforeAll(async () => {
    const bank = await api.post('/api/banks').set(auth(A)).send({ name: `Cuenta depósito ${tag}`, bank: 'Banco Nación', accountNumber: tag, currency: 'ARS' });
    expectStatus(bank, 201);
    bankId = bank.body.data.id;
    const cr = await api.post('/api/cash-registers').set(auth(A)).send({ name: `Caja depósito ${tag}` });
    expectStatus(cr, 201);
    cashId = cr.body.data.id;
  });

  it('banco: no se deposita dos veces; el rechazo debita la cuenta; vuelto a cartera se puede volver a depositar', async () => {
    const { reciboId } = await chequeCobrado('CUENTA_CORRIENTE', 'B');
    const deposit = () => api.post(`/api/banks/${bankId}/deposit-check/${reciboId}`).set(auth(A));

    expectStatus(await deposit(), 200);
    expect(await bankBalance()).toBe(1210);
    const again = await deposit();
    expectStatus(again, 400);
    expect(again.body.message).toBe('El cheque ya fue depositado');
    expect(await bankBalance()).toBe(1210);

    expectStatus(await setStatus(reciboId, 'BOUNCED'), 200);
    expect(await checkStatus(reciboId)).toBe('BOUNCED');
    expect(await bankBalance()).toBe(0);
    const movs = await prisma.$queryRaw<{ type: string; description: string }[]>`
      SELECT type, description FROM bank_movements WHERE "bankAccountId" = ${bankId} ORDER BY "createdAt"`;
    expect(movs.map((m) => m.type)).toEqual(['CREDIT', 'DEBIT']);
    expect(movs[1].description).toMatch(/^Rechazo cheque 285-002-/);

    // Rechazado no se deposita; vuelto a cartera, sí.
    expectStatus(await deposit(), 400);
    expectStatus(await setStatus(reciboId, 'PENDING'), 200);
    expectStatus(await deposit(), 200);
    expect(await bankBalance()).toBe(1210);
  });

  it('caja (venta de contado): no crea crédito en la CC; el rechazo saca el importe de la caja', async () => {
    const { reciboId, customerId } = await chequeCobrado('CONTADO', 'K');
    const deposit = () => api.patch(`/api/recibos/${reciboId}/deposit-cash`).set(auth(A)).send({ cashRegisterId: cashId });

    expectStatus(await deposit(), 200);
    expect(await ccMovs(customerId)).toEqual([]);
    expect(await cajaNeta()).toBe(1210);
    expectStatus(await deposit(), 400);
    expect(await cajaNeta()).toBe(1210);

    // El ingreso del cheque no se anula a mano: se revierte rechazando el cheque.
    const [ingreso] = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM cash_movements WHERE "cashRegisterId" = ${cashId} AND concept = 'CHEQUE_DEPOSITADO'`;
    const cancel = await api.post(`/api/cash-registers/${cashId}/cash-movements/${ingreso.id}/cancel`).set(auth(A)).send({});
    expectStatus(cancel, 400);

    expectStatus(await setStatus(reciboId, 'BOUNCED'), 200);
    expect(await cajaNeta()).toBe(0);
    // Queda la deuda del rechazo y nada que la compense.
    const cc = await ccMovs(customerId);
    expect(cc.map((m) => [m.type, Number(m.amount)])).toEqual([['DEBIT', 1210]]);
  });

  it('caja (venta en cuenta corriente): el depósito suma a la caja y Acreditado es un estado final', async () => {
    const { reciboId } = await chequeCobrado('CUENTA_CORRIENTE', 'C');
    const antes = await cajaNeta();
    expectStatus(await api.patch(`/api/recibos/${reciboId}/deposit-cash`).set(auth(A)).send({ cashRegisterId: cashId }), 200);
    expect(await cajaNeta()).toBe(antes + 1210);
    expectStatus(await setStatus(reciboId, 'CLEARED'), 200);
    // Acreditado es final.
    expectStatus(await setStatus(reciboId, 'BOUNCED'), 400);
    expect(await cajaNeta()).toBe(antes + 1210);
  });

  it('el estado Depositado solo se alcanza depositando, y las transiciones se validan', async () => {
    const { reciboId } = await chequeCobrado('CUENTA_CORRIENTE', 'T');
    expectStatus(await setStatus(reciboId, 'DEPOSITED'), 400);
    expectStatus(await setStatus(reciboId, 'CLEARED'), 400);
    expect(await checkStatus(reciboId)).toBe('PENDING');
    expectStatus(await setStatus(reciboId, 'RETURNED'), 200);
    expectStatus(await setStatus(reciboId, 'PENDING'), 200);
  });
  describe('cheques cargados a mano (ingreso)', () => {
    let n = 0;
    const nuevoCheque = async () => {
      n += 1;
      const res = await api.post('/api/cheques').set(auth(A)).send({
        type: 'INGRESO', checkNumber: `0011-0320-9${tag}${n}`, bank: 'Banco Nación', amount: 5000, issuer: 'Librador manual (test)', dueDate: '2099-12-31',
      });
      expectStatus(res, 201);
      return res.body.data.id as string;
    };
    const setManual = (id: string, status: string, extra: Record<string, unknown> = {}) =>
      api.patch(`/api/cheques/${id}/status`).set(auth(A)).send({ status, ...extra });

    it('depositar acredita en la cuenta; rechazado ya depositado se debita; vuelto a cartera se re-deposita', async () => {
      const id = await nuevoCheque();
      const antes = await bankBalance();
      expectStatus(await setManual(id, 'DEPOSITED'), 400); // falta la cuenta
      expectStatus(await setManual(id, 'CLEARED'), 400);   // no se acredita sin depositar
      expectStatus(await setManual(id, 'DEPOSITED', { bankAccountId: bankId }), 200);
      expect(await bankBalance()).toBe(antes + 5000);
      expectStatus(await setManual(id, 'DEPOSITED', { bankAccountId: bankId }), 400); // dos veces no

      expectStatus(await setManual(id, 'BOUNCED'), 200);
      expect(await bankBalance()).toBe(antes);
      expectStatus(await setManual(id, 'PENDING'), 200);
      expectStatus(await setManual(id, 'DEPOSITED', { bankAccountId: bankId }), 200);
      expectStatus(await setManual(id, 'CLEARED'), 200);
      expect(await bankBalance()).toBe(antes + 5000);
    });

    it('un cheque depositado antes del cambio (sin crédito en el banco) no se debita al rechazarlo', async () => {
      const id = await nuevoCheque();
      await prisma.$executeRaw`UPDATE cheques SET status = 'DEPOSITED', "bankAccountId" = ${bankId} WHERE id = ${id}`;
      const antes = await bankBalance();
      expectStatus(await setManual(id, 'BOUNCED'), 200);
      expect(await bankBalance()).toBe(antes);
    });
  });
});
