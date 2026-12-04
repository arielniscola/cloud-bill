import { api, auth, expectStatus, ensureDefaultWarehouse } from '../helpers';
import { ADMIN_A, ADMIN_B } from '../fixtures';

/**
 * GET /products/:id/stock-breakdown — modal de existencias de factura / OP:
 *  - stock, reservado y disponible por depósito (y totales);
 *  - qué comprobantes retienen lo reservado (factura y OP con RESERVE);
 *  - lo entregado por un remito deja de figurar como reservado;
 *  - cancelar la OP la saca de la lista;
 *  - otra empresa no lo ve.
 */
describe('Existencias del producto (stock-breakdown)', () => {
  const A = ADMIN_A;
  let warehouseId: string;
  let productId: string;
  let customerId: string;

  const breakdown = async () => {
    const res = await api.get(`/api/products/${productId}/stock-breakdown`).set(auth(A));
    expectStatus(res, 200);
    return res.body.data;
  };

  beforeAll(async () => {
    warehouseId = await ensureDefaultWarehouse(A);
    const customer = await api.post('/api/customers').set(auth(A)).send({ name: 'Cliente existencias (test)' });
    expectStatus(customer, 201);
    customerId = customer.body.data.id;

    const product = await api.post('/api/products').set(auth(A)).send({
      sku: `EXIST-${Date.now()}`, name: 'Producto existencias (test)', cost: 10, price: 100, taxRate: 21,
    });
    expectStatus(product, 201);
    productId = product.body.data.id;

    expectStatus(await api.post('/api/stock/movement').set(auth(A)).send({
      productId, warehouseId, type: 'PURCHASE', quantity: 50, reason: 'Carga inicial tests',
    }), 201);
  });

  it('sin reservas: todo el stock está disponible en el depósito', async () => {
    const d = await breakdown();
    expect(d.product).toMatchObject({ id: productId, name: 'Producto existencias (test)', trackStock: true });
    const wh = d.warehouses.find((w: any) => w.warehouseId === warehouseId);
    expect(wh).toMatchObject({ quantity: 50, reserved: 0, available: 50 });
    expect(d.totals).toEqual({ quantity: 50, reserved: 0, available: 50 });
    expect(d.reservations).toEqual([]);
    expect(d.unattributed).toEqual([]);
  });

  let opId: string;
  let invoiceId: string;

  it('OP y factura con reserva figuran con su cantidad y el disponible baja', async () => {
    const op = await api.post('/api/orden-pedidos').set(auth(A)).send({
      customerId, saleCondition: 'CONTADO', stockBehavior: 'RESERVE',
      items: [{ productId, description: 'Producto existencias (test)', quantity: 5, unitPrice: 100, taxRate: 21, subtotal: 500, taxAmount: 105, total: 605 }],
    });
    expectStatus(op, 201);
    opId = op.body.data.id;

    const inv = await api.post('/api/invoices').set(auth(A)).send({
      type: 'FACTURA_B', customerId, saleCondition: 'CONTADO', stockBehavior: 'RESERVE',
      items: [{ productId, quantity: 3, unitPrice: 100, taxRate: 21 }],
    });
    expectStatus(inv, 201);
    invoiceId = inv.body.data.id;

    // En borrador la factura todavía no reserva.
    let d = await breakdown();
    expect(d.reservations.map((r: any) => r.kind)).toEqual(['ORDEN_PEDIDO']);

    expectStatus(await api.patch(`/api/invoices/${invoiceId}/status`).set(auth(A)).send({ status: 'ISSUED' }), 200);

    d = await breakdown();
    expect(d.totals).toEqual({ quantity: 50, reserved: 8, available: 42 });
    const byKind = Object.fromEntries(d.reservations.map((r: any) => [r.kind, r]));
    expect(byKind.ORDEN_PEDIDO).toMatchObject({ id: opId, quantity: 5, warehouseId, customerName: 'CLIENTE EXISTENCIAS (TEST)' });
    expect(byKind.INVOICE).toMatchObject({ id: invoiceId, quantity: 3, warehouseId });
    expect(d.unattributed).toEqual([]);
  });

  it('lo entregado por el remito de la factura deja de estar reservado', async () => {
    const remito = await api.post('/api/remitos').set(auth(A)).send({
      customerId, invoiceId, items: [{ productId, quantity: 3 }],
    });
    expectStatus(remito, 201);
    const item = remito.body.data.items[0];
    expectStatus(await api.post(`/api/remitos/${remito.body.data.id}/deliver`).set(auth(A)).send({
      items: [{ remitoItemId: item.id, quantity: 2 }],
    }), 200);

    const d = await breakdown();
    expect(d.totals).toEqual({ quantity: 48, reserved: 6, available: 42 });
    expect(d.reservations.find((r: any) => r.kind === 'INVOICE').quantity).toBe(1);
  });

  it('cancelar la OP libera su reserva y sale de la lista', async () => {
    expectStatus(await api.patch(`/api/orden-pedidos/${opId}/status`).set(auth(A)).send({ status: 'CANCELLED' }), 200);
    const d = await breakdown();
    expect(d.totals.reserved).toBe(1);
    expect(d.reservations.map((r: any) => r.kind)).toEqual(['INVOICE']);
  });

  it('variantId=none (línea sin variante) coincide con el total en un producto sin variantes', async () => {
    const res = await api.get(`/api/products/${productId}/stock-breakdown?variantId=none`).set(auth(A));
    expectStatus(res, 200);
    const all = await breakdown();
    expect(res.body.data.variantId).toBe('none');
    expect(res.body.data.product.hasVariants).toBe(false);
    expect(res.body.data.totals).toEqual(all.totals);
    expect(res.body.data.reservations).toEqual(all.reservations);
  });

  it('la reserva queda en su depósito aunque después cambie el depósito por defecto', async () => {
    const reservedIn = async (wh: string) => {
      const d = await breakdown();
      return d.warehouses.find((w: any) => w.warehouseId === wh)?.reserved ?? 0;
    };
    const before = await reservedIn(warehouseId);

    // OP sin depósito elegido → reserva en el por defecto (y queda fijado en la OP).
    const op = await api.post('/api/orden-pedidos').set(auth(A)).send({
      customerId, saleCondition: 'CONTADO', stockBehavior: 'RESERVE',
      items: [{ productId, description: 'Producto existencias (test)', quantity: 4, unitPrice: 100, taxRate: 21, subtotal: 400, taxAmount: 84, total: 484 }],
    });
    expectStatus(op, 201);
    expect(await reservedIn(warehouseId)).toBe(before + 4);

    const other = await api.post('/api/warehouses').set(auth(A)).send({ name: 'Depósito nuevo por defecto (test)', isDefault: true });
    expectStatus(other, 201);
    try {
      // La lista atribuye la reserva al depósito original, no al nuevo por defecto.
      const d = await breakdown();
      expect(d.reservations.find((r: any) => r.id === op.body.data.id)).toMatchObject({ warehouseId, quantity: 4 });
      expect(d.unattributed).toEqual([]);

      // Cancelar libera en el depósito donde se reservó.
      expectStatus(await api.patch(`/api/orden-pedidos/${op.body.data.id}/status`).set(auth(A)).send({ status: 'CANCELLED' }), 200);
      expect(await reservedIn(warehouseId)).toBe(before);
      expect(await reservedIn(other.body.data.id)).toBe(0);
    } finally {
      // Los demás tests usan el depósito por defecto original.
      expectStatus(await api.put(`/api/warehouses/${warehouseId}`).set(auth(A)).send({ isDefault: true }), 200);
    }
  });

  it('otra empresa recibe 404', async () => {
    const res = await api.get(`/api/products/${productId}/stock-breakdown`).set(auth(ADMIN_B));
    expect(res.status).toBe(404);
  });
});
