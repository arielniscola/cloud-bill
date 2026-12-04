import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A, SELLER_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';

/**
 * Eliminar imputaciones de cuenta corriente (borrado físico, solo ADMIN):
 * todo tiene que quedar exactamente como antes de imputar.
 *  - Proveedores: factura ↔ NC + pago a cuenta + diferencia manual.
 *  - Clientes: factura ↔ pago a cuenta / NC (recibo de compensación).
 */
describe('Eliminar imputaciones de cuenta corriente', () => {
  const A = ADMIN_A;

  describe('proveedores', () => {
    let supplierId: string;

    const supplierBalance = async () => {
      const r = await api.get(`/api/orden-pagos/supplier/${supplierId}/account`).set(auth(A));
      expectStatus(r, 200);
      return Number(r.body.data.balance.ARS ?? 0);
    };
    const openItems = async () => (await api.get(`/api/orden-pagos/supplier/${supplierId}/open-items`).set(auth(A))).body.data;
    const piStatus = async (id: string) => (await api.get(`/api/purchase-invoices/${id}`).set(auth(A))).body.data.status;
    const body = (number: string, amount: number, extra: Record<string, unknown> = {}) => {
      const subtotal = Math.round((amount / 1.21) * 100) / 100;
      return {
        supplierId, number, type: 'FACTURA_A', subtotal, taxRate: 21,
        taxAmount: Math.round((amount - subtotal) * 100) / 100, amount, saleCondition: 'CUENTA_CORRIENTE', ...extra,
      };
    };

    beforeAll(async () => {
      const s = await api.post('/api/suppliers').set(auth(A)).send({ name: 'Proveedor eliminar imputación (test)', cuit: '30-55555555-5' });
      expectStatus(s, 201);
      supplierId = s.body.data.id;
    });

    it('borra la imputación y libera factura, NC, pago a cuenta y diferencia manual', async () => {
      const inv = await api.post('/api/purchase-invoices').set(auth(A)).send(body('0001-00007001', 12100));
      expectStatus(inv, 201);
      const nc = await api.post('/api/purchase-invoices').set(auth(A))
        .send(body('0001-00007002', 2420, { type: 'NOTA_CREDITO_A', originInvoiceId: inv.body.data.id }));
      expectStatus(nc, 201);
      const op = await api.post('/api/orden-pagos').set(auth(A)).send({ supplierId, paymentMethod: 'CASH', amount: 5000 });
      expectStatus(op, 201);
      expectStatus(await api.post(`/api/orden-pagos/${op.body.data.id}/pay`).set(auth(A)), 200);

      const balanceBefore = await supplierBalance();
      const open = await openItems();
      const pac = open.credits.find((c: { source: string; balance: number }) => c.source === 'MOVEMENT' && c.balance === 5000);
      expect(pac).toBeTruthy();
      expect(open.credits.find((c: { purchaseInvoiceId?: string }) => c.purchaseInvoiceId === nc.body.data.id)).toBeTruthy();

      const adj = await api.post(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A)).send({
        currency: 'ARS',
        debits: [{ purchaseInvoiceId: inv.body.data.id, amount: 7520 }],
        credits: [{ purchaseInvoiceId: nc.body.data.id, amount: 2420 }, { movementId: pac.movementId, amount: 5000 }],
        manualAmount: 100,
      });
      expectStatus(adj, 201);
      expect(await piStatus(inv.body.data.id)).toBe('PARTIALLY_PAID');
      expect(await piStatus(nc.body.data.id)).toBe('PAID');
      expect(await supplierBalance()).toBeCloseTo(balanceBefore - 100, 2);

      const list = await api.get(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A));
      expectStatus(list, 200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].items.map((i: { docNumber: string }) => i.docNumber)).toEqual(
        expect.arrayContaining(['0001-00007001', '0001-00007002'])
      );

      // Solo ADMIN puede eliminar
      expectStatus(await api.delete(`/api/orden-pagos/supplier/${supplierId}/adjustments/${adj.body.data.id}`).set(auth(SELLER_A)), 403);

      const del = await api.delete(`/api/orden-pagos/supplier/${supplierId}/adjustments/${adj.body.data.id}`).set(auth(A));
      expectStatus(del, 200);

      expect(await piStatus(inv.body.data.id)).toBe('PENDING');
      expect(await piStatus(nc.body.data.id)).toBe('PENDING');
      expect(await supplierBalance()).toBeCloseTo(balanceBefore, 2);
      const after = await openItems();
      expect(after.credits.find((c: { movementId?: string }) => c.movementId === pac.movementId)?.balance).toBe(5000);
      expect(after.debits.find((d: { purchaseInvoiceId?: string }) => d.purchaseInvoiceId === inv.body.data.id)?.balance).toBe(12100);

      // No queda rastro: ni cabecera, ni ítems, ni movimiento de la diferencia.
      const [left] = await prisma.$queryRawUnsafe<Array<{ a: number; i: number; m: number }>>(
        `SELECT (SELECT COUNT(*)::int FROM "supplier_cc_adjustments" WHERE id = '${adj.body.data.id}') AS a,
                (SELECT COUNT(*)::int FROM "supplier_cc_adjustment_items" WHERE "adjustmentId" = '${adj.body.data.id}') AS i,
                (SELECT COUNT(*)::int FROM "supplier_account_movements" WHERE "adjustmentId" = '${adj.body.data.id}') AS m`
      );
      expect(left).toEqual({ a: 0, i: 0, m: 0 });

      // El saldo corrido del último movimiento coincide con el saldo real.
      const [last] = await prisma.$queryRawUnsafe<Array<{ balance: unknown }>>(
        `SELECT balance FROM "supplier_account_movements" WHERE "supplierId" = '${supplierId}' AND currency = 'ARS'
         ORDER BY "createdAt" DESC, id DESC LIMIT 1`
      );
      expect(Number(last.balance)).toBeCloseTo(await supplierBalance(), 2);

      // Se puede volver a imputar
      const again = await api.post(`/api/orden-pagos/supplier/${supplierId}/adjustments`).set(auth(A)).send({
        currency: 'ARS',
        debits: [{ purchaseInvoiceId: inv.body.data.id, amount: 5000 }],
        credits: [{ movementId: pac.movementId, amount: 5000 }],
      });
      expectStatus(again, 201);
    });

    it('404 para una imputación de otro proveedor', async () => {
      const r = await api.delete(`/api/orden-pagos/supplier/${supplierId}/adjustments/00000000-0000-4000-8000-000000000000`).set(auth(A));
      expectStatus(r, 404);
    });
  });

  describe('clientes', () => {
    let productId: string;
    let customerId: string;

    const balance = async () => {
      const r = await api.get(`/api/current-accounts/customer/${customerId}/balance`).set(auth(A));
      expectStatus(r, 200);
      return Number(r.body.data?.balance ?? r.body.data);
    };
    const invoice = async (id: string) => (await api.get(`/api/invoices/${id}`).set(auth(A))).body.data;
    const credits = async () => (await api.get(`/api/current-accounts/customer/${customerId}/credits`).set(auth(A))).body.data;
    const imputations = async () => (await api.get(`/api/current-accounts/customer/${customerId}/imputations`).set(auth(A))).body.data;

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
        sku: `IMP-${Date.now()}`, name: 'Servicio imputación (test)', cost: 0, price: 1000, taxRate: 21, trackStock: false,
      });
      expectStatus(product, 201);
      productId = product.body.data.id;
      const customer = await api.post('/api/customers').set(auth(A)).send({ name: 'Cliente eliminar imputación (test)', saleCondition: 'CUENTA_CORRIENTE' });
      expectStatus(customer, 201);
      customerId = customer.body.data.id;
    });

    it('borra la compensación contra un pago a cuenta: la factura se reabre y el crédito vuelve', async () => {
      const pac = await api.post(`/api/current-accounts/customer/${customerId}/payment`).set(auth(A)).send({ amount: 3000, paymentMethod: 'CASH' });
      expectStatus(pac, 201);
      const credit = (await credits()).find((c: { amount: number }) => c.amount === 3000);
      const inv = await emit({}, 2000); // 2.420
      const before = await balance();

      const comp = await api.post(`/api/invoices/${inv.id}/pay`).set(auth(A))
        .send({ amount: 2420, paymentMethod: 'COMPENSACION', creditMovementId: credit.creditMovementId });
      expect([200, 201]).toContain(comp.status);
      expect((await invoice(inv.id)).status).toBe('PAID');

      const list = await imputations();
      const imp = list.find((i: { id: string }) => i.id === comp.body.recibo.id);
      expect(imp).toBeTruthy();
      expect(imp.invoice.number).toBe(inv.number);

      expectStatus(await api.delete(`/api/current-accounts/customer/${customerId}/imputations/${imp.id}`).set(auth(SELLER_A)), 403);
      const del = await api.delete(`/api/current-accounts/customer/${customerId}/imputations/${imp.id}`).set(auth(A));
      expectStatus(del, 200);

      expect((await invoice(inv.id)).status).toBe('ISSUED');
      expect(await balance()).toBeCloseTo(before, 2);
      expect((await credits()).find((c: { creditMovementId?: string }) => c.creditMovementId === credit.creditMovementId)?.balance).toBeCloseTo(3000, 2);
      const [left] = await prisma.$queryRawUnsafe<Array<{ n: number }>>(`SELECT COUNT(*)::int AS n FROM "recibos" WHERE id = '${imp.id}'`);
      expect(left.n).toBe(0);
    });

    it('borra la aplicación automática de una NC a su factura: la NC queda libre', async () => {
      const inv = await emit({}, 10000);                                      // 12.100
      const nc = await emit({ type: 'NOTA_CREDITO_B', originInvoiceId: inv.id }, 1000); // 1.210
      expect((await invoice(inv.id)).status).toBe('PARTIALLY_PAID');
      expect((await invoice(nc.id)).status).toBe('PAID');
      const before = await balance();

      const imp = (await imputations()).find((i: { credit: { id: string } | null }) => i.credit?.id === nc.id);
      expect(imp).toBeTruthy();
      expectStatus(await api.delete(`/api/current-accounts/customer/${customerId}/imputations/${imp.id}`).set(auth(A)), 200);

      expect((await invoice(inv.id)).status).toBe('ISSUED');
      expect((await invoice(nc.id)).status).toBe('ISSUED');
      expect(await balance()).toBeCloseTo(before, 2); // ambas en CC: la compensación no movía la cuenta
      expect((await credits()).find((c: { creditInvoiceId?: string }) => c.creditInvoiceId === nc.id)?.balance).toBeCloseTo(1210, 2);
    });

    it('no permite eliminar un recibo que no es de compensación', async () => {
      const inv = await emit({}, 1000);
      const pay = await api.post(`/api/invoices/${inv.id}/pay`).set(auth(A)).send({ amount: 1210, paymentMethod: 'CASH' });
      expect([200, 201]).toContain(pay.status);
      const r = await api.delete(`/api/current-accounts/customer/${customerId}/imputations/${pay.body.recibo.id}`).set(auth(A));
      expectStatus(r, 400);
    });
  });
});
