import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';

/**
 * Pagar una factura con un pago a cuenta o una NC que NO cubre el total: la
 * factura queda PARTIALLY_PAID con el saldo restante pendiente, y el crédito
 * se consume solo por lo que cubre.
 */
describe('Imputación parcial con pago a cuenta / NC', () => {
  const A = ADMIN_A;

  describe('proveedores', () => {
    let supplierId: string;
    const openItems = async () => (await api.get(`/api/orden-pagos/supplier/${supplierId}/open-items`).set(auth(A))).body.data;
    const piStatus = async (id: string) => (await api.get(`/api/purchase-invoices/${id}`).set(auth(A))).body.data.status;
    const supplierBalance = async () => {
      const r = await api.get(`/api/orden-pagos/supplier/${supplierId}/account`).set(auth(A));
      expectStatus(r, 200);
      return Number(r.body.data.balance.ARS ?? 0);
    };
    const body = (number: string, amount: number, extra: Record<string, unknown> = {}) => {
      const subtotal = Math.round((amount / 1.21) * 100) / 100;
      return {
        supplierId, number, type: 'FACTURA_A', subtotal, taxRate: 21,
        taxAmount: Math.round((amount - subtotal) * 100) / 100, amount, saleCondition: 'CUENTA_CORRIENTE', ...extra,
      };
    };

    beforeAll(async () => {
      const s = await api.post('/api/suppliers').set(auth(A)).send({ name: 'Proveedor imputación parcial (test)', cuit: '30-68686868-6' });
      expectStatus(s, 201);
      supplierId = s.body.data.id;
    });

    it('un pago a cuenta menor deja la factura PARTIALLY_PAID con el saldo pendiente', async () => {
      const inv = await api.post('/api/purchase-invoices').set(auth(A)).send(body('0002-00000001', 12100));
      expectStatus(inv, 201);
      const op = await api.post('/api/orden-pagos').set(auth(A)).send({ supplierId, paymentMethod: 'CASH', amount: 5000 });
      expectStatus(op, 201);
      expectStatus(await api.post(`/api/orden-pagos/${op.body.data.id}/pay`).set(auth(A)), 200);
      const pac = (await openItems()).credits.find((c: { source: string; balance: number }) => c.source === 'MOVEMENT' && c.balance === 5000);

      // La pantalla manda la factura por su saldo completo y el crédito por lo que tiene.
      const adj = await api.post(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A)).send({
        currency: 'ARS',
        debits: [{ purchaseInvoiceId: inv.body.data.id, amount: 12100 }],
        credits: [{ movementId: pac.movementId, amount: 5000 }],
      });
      expectStatus(adj, 201);

      expect(await piStatus(inv.body.data.id)).toBe('PARTIALLY_PAID');
      const open = await openItems();
      expect(open.debits.find((d: { purchaseInvoiceId?: string }) => d.purchaseInvoiceId === inv.body.data.id)?.balance).toBeCloseTo(7100, 2);
      expect(open.credits.find((c: { movementId?: string }) => c.movementId === pac.movementId)).toBeUndefined();
      // La CC y la factura dicen lo mismo: se deben 7.100.
      expect(await supplierBalance()).toBeCloseTo(7100, 2);

      // Una NC que tampoco alcanza: sigue parcial con el nuevo saldo.
      const nc = await api.post('/api/purchase-invoices').set(auth(A))
        .send(body('0002-00000002', 2420, { type: 'NOTA_CREDITO_A', originInvoiceId: inv.body.data.id }));
      expectStatus(nc, 201);
      const adj2 = await api.post(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A)).send({
        currency: 'ARS',
        debits: [{ purchaseInvoiceId: inv.body.data.id, amount: 7100 }],
        credits: [{ purchaseInvoiceId: nc.body.data.id, amount: 2420 }],
      });
      expectStatus(adj2, 201);
      expect(await piStatus(inv.body.data.id)).toBe('PARTIALLY_PAID');
      expect(await piStatus(nc.body.data.id)).toBe('PAID');
      expect((await openItems()).debits.find((d: { purchaseInvoiceId?: string }) => d.purchaseInvoiceId === inv.body.data.id)?.balance)
        .toBeCloseTo(4680, 2);
    });

    it('sin crédito ni ajuste manual no se puede imputar', async () => {
      const inv = await api.post('/api/purchase-invoices').set(auth(A)).send(body('0002-00000003', 1000));
      expectStatus(inv, 201);
      const r = await api.post(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A)).send({
        currency: 'ARS', debits: [{ purchaseInvoiceId: inv.body.data.id, amount: 1000 }], credits: [],
      });
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(await piStatus(inv.body.data.id)).toBe('PENDING');
    });
  });

  describe('clientes', () => {
    let productId: string;
    let customerId: string;
    const invoice = async (id: string) => (await api.get(`/api/invoices/${id}`).set(auth(A))).body.data;
    const credits = async () => (await api.get(`/api/current-accounts/customer/${customerId}/credits`).set(auth(A))).body.data;

    async function emit(extra: Record<string, unknown>, unitPrice: number) {
      const created = await api.post('/api/invoices').set(auth(A)).send({
        type: 'FACTURA_B', customerId, saleCondition: 'CUENTA_CORRIENTE', ...extra,
        items: [{ productId, quantity: 1, unitPrice, taxRate: 21 }],
      });
      expectStatus(created, 201);
      expectStatus(await api.patch(`/api/invoices/${created.body.data.id}/status`).set(auth(A)).send({ status: 'ISSUED' }), 200);
      return created.body.data;
    }

    beforeAll(async () => {
      const product = await api.post('/api/products').set(auth(A)).send({
        sku: `PAR-${Date.now()}`, name: 'Servicio parcial (test)', cost: 0, price: 1000, taxRate: 21, trackStock: false,
      });
      expectStatus(product, 201);
      productId = product.body.data.id;
      const customer = await api.post('/api/customers').set(auth(A)).send({ name: 'Cliente imputación parcial (test)', saleCondition: 'CUENTA_CORRIENTE' });
      expectStatus(customer, 201);
      customerId = customer.body.data.id;
    });

    it('un pago a cuenta menor deja la factura PARTIALLY_PAID con el saldo pendiente', async () => {
      const pac = await api.post(`/api/current-accounts/customer/${customerId}/payment`).set(auth(A)).send({ amount: 1000, paymentMethod: 'CASH' });
      expectStatus(pac, 201);
      const credit = (await credits()).find((c: { amount: number }) => c.amount === 1000);
      const inv = await emit({}, 2000); // 2.420

      const comp = await api.post(`/api/invoices/${inv.id}/pay`).set(auth(A))
        .send({ amount: 1000, paymentMethod: 'COMPENSACION', creditMovementId: credit.creditMovementId });
      expect([200, 201]).toContain(comp.status);

      const detail = await invoice(inv.id);
      expect(detail.status).toBe('PARTIALLY_PAID');
      expect(detail.pendingAmount).toBeCloseTo(1420, 2);
      expect((await credits()).find((c: { creditMovementId?: string }) => c.creditMovementId === credit.creditMovementId)).toBeUndefined();
    });

    it('una NC menor deja la factura PARTIALLY_PAID con el saldo pendiente', async () => {
      // NC con saldo libre: su factura de origen ya estaba cobrada.
      const origin = await emit({}, 1000); // 1.210
      const pay = await api.post(`/api/invoices/${origin.id}/pay`).set(auth(A)).send({ amount: 1210, paymentMethod: 'CASH' });
      expect([200, 201]).toContain(pay.status);
      const nc = await emit({ type: 'NOTA_CREDITO_B', originInvoiceId: origin.id }, 1000); // 1.210 libre

      const inv = await emit({}, 10000); // 12.100
      const comp = await api.post(`/api/invoices/${inv.id}/pay`).set(auth(A))
        .send({ amount: 1210, paymentMethod: 'COMPENSACION', creditInvoiceId: nc.id });
      expect([200, 201]).toContain(comp.status);

      const detail = await invoice(inv.id);
      expect(detail.status).toBe('PARTIALLY_PAID');
      expect(detail.pendingAmount).toBeCloseTo(10890, 2);
      expect((await invoice(nc.id)).status).toBe('PAID');
    });
  });
});
