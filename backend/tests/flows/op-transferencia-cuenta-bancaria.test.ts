import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A, ADMIN_B } from '../fixtures';

/**
 * OP con transferencia contra una cuenta bancaria propia:
 *  - al pagar, cada transferencia con cuenta elegida debita esa cuenta (DEBIT);
 *  - una OP con dos transferencias debita dos cuentas distintas;
 *  - al anular la OP pagada, cada cuenta recibe la reversa (CREDIT);
 *  - se rechazan cuentas de otra empresa, inactivas o de otra moneda;
 *  - una cuenta usada en una OP no se puede eliminar (400, no 500).
 */
describe('OP: transferencia debita la cuenta bancaria', () => {
  const A = ADMIN_A;
  let supplierId: string;
  let invSeq = 0;

  async function newAccount(name: string, currency: 'ARS' | 'USD' = 'ARS', user = A): Promise<string> {
    const res = await api.post('/api/banks').set(auth(user)).send({ name, bank: 'Banco Test', currency });
    expectStatus(res, 201);
    return res.body.data.id;
  }

  async function balance(id: string): Promise<number> {
    const res = await api.get(`/api/banks/${id}`).set(auth(A));
    expectStatus(res, 200);
    return Number(res.body.data.balance);
  }

  async function movements(id: string): Promise<any[]> {
    const res = await api.get(`/api/banks/${id}/movements`).set(auth(A));
    expectStatus(res, 200);
    const d = res.body.data;
    return Array.isArray(d) ? d : (d.movements ?? d.data ?? []);
  }

  async function invoice(amount: number): Promise<string> {
    invSeq += 1;
    const subtotal = Math.round((amount / 1.21) * 100) / 100;
    const res = await api.post('/api/purchase-invoices').set(auth(A)).send({
      supplierId, number: `0031-${String(invSeq).padStart(8, '0')}`, type: 'FACTURA_A', subtotal, taxRate: 21,
      taxAmount: Math.round((amount - subtotal) * 100) / 100, amount, saleCondition: 'CUENTA_CORRIENTE',
    });
    expectStatus(res, 201);
    return res.body.data.id;
  }

  beforeAll(async () => {
    const res = await api.post('/api/suppliers').set(auth(A)).send({ name: 'Proveedor transferencias (test)', cuit: '30-73131313-1' });
    expectStatus(res, 201);
    supplierId = res.body.data.id;
  });

  it('pagar debita la cuenta y anular la devuelve', async () => {
    const acc = await newAccount('Cuenta OP 1 (test)');
    const before = await balance(acc);
    const inv = await invoice(1210);

    const create = await api.post('/api/orden-pagos').set(auth(A)).send({
      supplierId,
      items: [{ purchaseInvoiceId: inv, amount: 1210 }],
      payments: [{ method: 'BANK_TRANSFER', amount: 1210, bankAccountId: acc, reference: 'TRX-A' }],
    });
    expectStatus(create, 201);
    const op = create.body.data;
    expect(op.payments[0].bankAccountId).toBe(acc);

    // Crear (sin pagar) no mueve el banco.
    expect(await balance(acc)).toBeCloseTo(before, 2);

    expectStatus(await api.post(`/api/orden-pagos/${op.id}/pay`).set(auth(A)), 200);
    expect(await balance(acc)).toBeCloseTo(before - 1210, 2);
    const debits = (await movements(acc)).filter((m) => m.type === 'DEBIT' && m.ordenPagoId === op.id);
    expect(debits).toHaveLength(1);
    expect(Number(debits[0].amount)).toBeCloseTo(1210, 2);

    // El detalle devuelve el nombre de la cuenta.
    const detail = await api.get(`/api/orden-pagos/${op.id}`).set(auth(A));
    expectStatus(detail, 200);
    expect(detail.body.data.payments[0].bankAccountName).toBe('Cuenta OP 1 (test)');

    expectStatus(await api.delete(`/api/orden-pagos/${op.id}`).set(auth(A)), 200);
    expect(await balance(acc)).toBeCloseTo(before, 2);
    // La reversa va sin ordenPagoId (un re-pago no debe tomarla como débito): se identifica por descripción.
    const credits = (await movements(acc)).filter((m) => m.type === 'CREDIT');
    expect(credits).toHaveLength(1);
    expect(Number(credits[0].amount)).toBeCloseTo(1210, 2);
    expect(credits[0].description).toBe(`Anulación Orden de Pago ${op.number}`);
    expect(credits[0].ordenPagoId ?? null).toBeNull();
  });

  it('dos transferencias debitan dos cuentas distintas', async () => {
    const acc1 = await newAccount('Cuenta OP 2a (test)');
    const acc2 = await newAccount('Cuenta OP 2b (test)');
    const inv = await invoice(1000);

    const create = await api.post('/api/orden-pagos').set(auth(A)).send({
      supplierId,
      items: [{ purchaseInvoiceId: inv, amount: 1000 }],
      payments: [
        { method: 'BANK_TRANSFER', amount: 600, bankAccountId: acc1 },
        { method: 'BANK_TRANSFER', amount: 400, bankAccountId: acc2 },
      ],
    });
    expectStatus(create, 201);
    expectStatus(await api.post(`/api/orden-pagos/${create.body.data.id}/pay`).set(auth(A)), 200);

    expect(await balance(acc1)).toBeCloseTo(-600, 2);
    expect(await balance(acc2)).toBeCloseTo(-400, 2);
  });

  it('transferencia sin cuenta elegida no mueve ningún banco (compatibilidad)', async () => {
    const acc = await newAccount('Cuenta OP 3 (test)');
    const inv = await invoice(500);
    const create = await api.post('/api/orden-pagos').set(auth(A)).send({
      supplierId,
      items: [{ purchaseInvoiceId: inv, amount: 500 }],
      payments: [{ method: 'BANK_TRANSFER', amount: 500 }],
    });
    expectStatus(create, 201);
    expectStatus(await api.post(`/api/orden-pagos/${create.body.data.id}/pay`).set(auth(A)), 200);
    expect(await balance(acc)).toBeCloseTo(0, 2);
  });

  it('rechaza cuenta de otra empresa, inactiva o de otra moneda', async () => {
    const foreign = await newAccount('Cuenta empresa B (test)', 'ARS', ADMIN_B);
    const usd = await newAccount('Cuenta USD (test)', 'USD');
    const inactive = await newAccount('Cuenta inactiva (test)');
    expectStatus(await api.put(`/api/banks/${inactive}`).set(auth(A)).send({ isActive: false }), 200);

    const send = (bankAccountId: string) => api.post('/api/orden-pagos').set(auth(A)).send({
      supplierId, paymentMethod: 'BANK_TRANSFER', amount: 100,
      payments: [{ method: 'BANK_TRANSFER', amount: 100, bankAccountId }],
    });

    expect((await send(foreign)).status).toBe(404);
    const resUsd = await send(usd);
    expect(resUsd.status).toBe(400);
    expect(resUsd.body.message).toMatch(/USD/);
    const resInactive = await send(inactive);
    expect(resInactive.status).toBe(400);
    expect(resInactive.body.message).toMatch(/inactiva/);
  });

  it('no deja eliminar una cuenta usada en una OP (aunque no esté pagada)', async () => {
    const acc = await newAccount('Cuenta OP 5 (test)');
    const create = await api.post('/api/orden-pagos').set(auth(A)).send({
      supplierId, paymentMethod: 'BANK_TRANSFER', amount: 50,
      payments: [{ method: 'BANK_TRANSFER', amount: 50, bankAccountId: acc }],
    });
    expectStatus(create, 201);

    const del = await api.delete(`/api/banks/${acc}`).set(auth(A));
    expect(del.status).toBe(400);
    expect(del.body.message).toMatch(/órdenes de pago/);
  });
});
