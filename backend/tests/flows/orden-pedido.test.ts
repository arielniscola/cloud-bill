import { api, auth, expectStatus, ensureDefaultWarehouse, getStockQty } from '../helpers';
import { ADMIN_A, OWNER_A } from '../fixtures';

/**
 * Flujo crítico: orden de pedido → conversión a factura.
 *  - La OP con DISCOUNT descuenta stock al CREARSE (no al convertir).
 *  - La conversión genera la factura fiscal SIN volver a mover stock
 *    y marca la OP como CONVERTED; no se puede convertir dos veces.
 */
describe('Flujo crítico: orden de pedido → factura', () => {
  const A = ADMIN_A;
  let warehouseId: string;
  let productId: string;
  let customerId: string;

  beforeAll(async () => {
    warehouseId = await ensureDefaultWarehouse(A);

    const customer = await api.post('/api/customers').set(auth(A)).send({ name: 'Cliente OP (test)' });
    expectStatus(customer, 201);
    customerId = customer.body.data.id;

    const product = await api
      .post('/api/products')
      .set(auth(A))
      .send({ sku: `OP-${Date.now()}`, name: 'Producto OP (test)', cost: 400, price: 800, taxRate: 21 });
    expectStatus(product, 201);
    productId = product.body.data.id;

    const stockIn = await api
      .post('/api/stock/movement')
      .set(auth(A))
      .send({ productId, warehouseId, type: 'PURCHASE', quantity: 50, reason: 'Carga inicial tests OP' });
    expectStatus(stockIn, 201);
  });

  it('crea la OP (descuenta stock), la convierte a factura una sola vez y sin doble descuento', async () => {
    const stockBefore = await getStockQty(A, productId, warehouseId);

    const created = await api
      .post('/api/orden-pedidos')
      .set(auth(A))
      .send({
        customerId,
        saleCondition: 'CONTADO',
        stockBehavior: 'DISCOUNT',
        items: [
          {
            productId,
            description: 'Producto OP (test)',
            quantity: 5,
            unitPrice: 800,
            taxRate: 21,
            subtotal: 4000,
            taxAmount: 840,
            total: 4840,
          },
        ],
      });
    expectStatus(created, 201);
    const op = created.body.data;
    expect(Number(op.total)).toBeCloseTo(4840, 2);

    // El stock se descuenta al crear la OP
    expect(await getStockQty(A, productId, warehouseId)).toBe(stockBefore - 5);

    const converted = await api
      .post(`/api/orden-pedidos/${op.id}/convert`)
      .set(auth(A))
      .send({ invoiceType: 'FACTURA_B' });
    expect([200, 201]).toContain(converted.status);
    const invoice = converted.body.data;
    expect(invoice.id).toBeDefined();
    expect(Number(invoice.total)).toBeCloseTo(4840, 2);

    // La conversión NO vuelve a mover stock
    expect(await getStockQty(A, productId, warehouseId)).toBe(stockBefore - 5);

    // La OP queda CONVERTED
    const opAfter = await api.get(`/api/orden-pedidos/${op.id}`).set(auth(A));
    expectStatus(opAfter, 200);
    expect(opAfter.body.data.status).toBe('CONVERTED');

    // Reintentar la conversión es rechazado
    const again = await api
      .post(`/api/orden-pedidos/${op.id}/convert`)
      .set(auth(A))
      .send({ invoiceType: 'FACTURA_B' });
    expectStatus(again, 400);
  });

  it('cobrar una OP deja el estado PARTIALLY_PAID / PAID (no falla con 500)', async () => {
    const created = await api
      .post('/api/orden-pedidos')
      .set(auth(A))
      .send({
        customerId,
        saleCondition: 'CONTADO',
        stockBehavior: 'DISCOUNT',
        items: [
          {
            productId,
            description: 'Producto OP (test)',
            quantity: 1,
            unitPrice: 800,
            taxRate: 21,
            subtotal: 800,
            taxAmount: 168,
            total: 968,
          },
        ],
      });
    expectStatus(created, 201);
    const id = created.body.data.id;
    if (created.body.data.status === 'DRAFT') {
      const confirmed = await api.patch(`/api/orden-pedidos/${id}/status`).set(auth(A)).send({ status: 'CONFIRMED' });
      expectStatus(confirmed, 200);
    }

    const partial = await api.post(`/api/orden-pedidos/${id}/pay`).set(auth(A)).send({ amount: 400, paymentMethod: 'CASH' });
    expect([200, 201]).toContain(partial.status);
    let op = await api.get(`/api/orden-pedidos/${id}`).set(auth(A));
    expect(op.body.data.status).toBe('PARTIALLY_PAID');

    const rest = await api.post(`/api/orden-pedidos/${id}/pay`).set(auth(A)).send({ amount: 568, paymentMethod: 'CASH' });
    expect([200, 201]).toContain(rest.status);
    op = await api.get(`/api/orden-pedidos/${id}`).set(auth(A));
    expect(op.body.data.status).toBe('PAID');
  });

  it('cancelar una OP devuelve el stock descontado', async () => {
    const stockBefore = await getStockQty(A, productId, warehouseId);

    const created = await api
      .post('/api/orden-pedidos')
      .set(auth(A))
      .send({
        customerId,
        saleCondition: 'CONTADO',
        stockBehavior: 'DISCOUNT',
        items: [
          {
            productId,
            description: 'Producto OP (test)',
            quantity: 3,
            unitPrice: 800,
            taxRate: 21,
            subtotal: 2400,
            taxAmount: 504,
            total: 2904,
          },
        ],
      });
    expectStatus(created, 201);
    expect(await getStockQty(A, productId, warehouseId)).toBe(stockBefore - 3);

    const cancelled = await api
      .patch(`/api/orden-pedidos/${created.body.data.id}/status`)
      .set(auth(A))
      .send({ status: 'CANCELLED' });
    expectStatus(cancelled, 200);

    expect(await getStockQty(A, productId, warehouseId)).toBe(stockBefore);
  });
  it('generar la OP desde un presupuesto lo pasa a Convertido', async () => {
    const item = {
      productId, description: 'Producto OP (test)', quantity: 2, unitPrice: 800,
      taxRate: 21, subtotal: 1600, taxAmount: 336, total: 1936,
    };
    const budget = await api.post('/api/budgets').set(auth(A)).send({ customerId, items: [item] });
    expectStatus(budget, 201);
    const budgetId = budget.body.data.id;
    expectStatus(await api.patch(`/api/budgets/${budgetId}/status`).set(auth(A)).send({ status: 'ACCEPTED' }), 200);

    const created = await api
      .post('/api/orden-pedidos')
      .set(auth(A))
      .send({ customerId, budgetId, saleCondition: 'CONTADO', stockBehavior: 'DISCOUNT', items: [item] });
    expectStatus(created, 201);

    const after = await api.get(`/api/budgets/${budgetId}`).set(auth(A));
    expectStatus(after, 200);
    expect(after.body.data.status).toBe('CONVERTED');
  });
  it('una OP facturada con saldo se sigue cobrando y el cobro salda la factura', async () => {
    const item = {
      productId, description: 'Producto OP (test)', quantity: 1, unitPrice: 800,
      taxRate: 21, subtotal: 800, taxAmount: 168, total: 968,
    };
    const created = await api.post('/api/orden-pedidos').set(auth(A))
      .send({ customerId, saleCondition: 'CONTADO', stockBehavior: 'DISCOUNT', items: [item] });
    expectStatus(created, 201);
    const opId = created.body.data.id;
    expectStatus(await api.patch(`/api/orden-pedidos/${opId}/status`).set(auth(A)).send({ status: 'CONFIRMED' }), 200);
    expectStatus(await api.post(`/api/orden-pedidos/${opId}/pay`).set(auth(A)).send({ amount: 500, paymentMethod: 'MERCADO_PAGO' }), 200);

    const converted = await api.post(`/api/orden-pedidos/${opId}/convert`).set(auth(A)).send({ invoiceType: 'FACTURA_B' });
    expect([200, 201]).toContain(converted.status);
    const invoiceId = converted.body.data.id;
    expect(converted.body.data.status).toBe('PARTIALLY_PAID');

    // El saldo se cobra por la orden; no puede superar lo pendiente.
    expect((await api.post(`/api/orden-pedidos/${opId}/pay`).set(auth(A)).send({ amount: 500, paymentMethod: 'MERCADO_PAGO' })).status).toBe(400);
    expectStatus(await api.post(`/api/orden-pedidos/${opId}/pay`).set(auth(A)).send({ amount: 468, paymentMethod: 'MERCADO_PAGO' }), 200);

    const invoice = await api.get(`/api/invoices/${invoiceId}`).set(auth(A));
    expect(invoice.body.data.status).toBe('PAID');
    const op = await api.get(`/api/orden-pedidos/${opId}`).set(auth(A));
    expect(op.body.data.status).toBe('CONVERTED');
  });

  it('el remito automático de una OP con descuento inmediato no se cancela suelto', async () => {
    const item = {
      productId, description: 'Producto OP (test)', quantity: 1, unitPrice: 800,
      taxRate: 21, subtotal: 800, taxAmount: 168, total: 968,
    };
    const created = await api.post('/api/orden-pedidos').set(auth(A))
      .send({ customerId, saleCondition: 'CONTADO', stockBehavior: 'DISCOUNT', items: [item] });
    expectStatus(created, 201);
    const remitos = await api.get(`/api/remitos?ordenPedidoId=${created.body.data.id}`).set(auth(A));
    const remito = (remitos.body.data.data ?? remitos.body.data).find((r: any) => r.ordenPedidoId === created.body.data.id);
    expect(remito).toBeDefined();
    const stockBefore = await getStockQty(A, productId, warehouseId);

    const cancel = await api.post(`/api/remitos/${remito.id}/cancel`).set(auth(OWNER_A)).send({});
    expect(cancel.status).toBe(400);
    expect(await getStockQty(A, productId, warehouseId)).toBe(stockBefore);
  });
});
