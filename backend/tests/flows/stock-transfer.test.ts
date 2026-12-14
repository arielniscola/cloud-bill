import { api, auth, expectStatus, ensureDefaultWarehouse } from '../helpers';
import { ADMIN_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';

/**
 * Transferencia entre almacenes: sale del origen, entra al destino y el motivo
 * que escribe el usuario queda en los dos movimientos (antes se descartaba y
 * quedaba siempre «Transfer to warehouse»).
 */
describe('Transferencia de stock entre almacenes', () => {
  let fromId: string;
  let toId: string;
  let productId: string;

  const movements = async () =>
    prisma.$queryRaw<{ type: string; warehouseId: string; reason: string | null }[]>`
      SELECT type::text AS type, "warehouseId", reason FROM stock_movements
      WHERE "productId" = ${productId} AND type::text LIKE 'TRANSFER%'
      ORDER BY "createdAt" ASC, type DESC`;
  const stockIn = async (warehouseId: string) => {
    const rows = await prisma.$queryRaw<{ quantity: unknown }[]>`
      SELECT quantity FROM stocks WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}`;
    return Number(rows[0]?.quantity ?? 0);
  };

  beforeAll(async () => {
    fromId = await ensureDefaultWarehouse(ADMIN_A);
    const wh = await api.post('/api/warehouses').set(auth(ADMIN_A)).send({ name: `Depósito transfer ${Date.now()}` });
    expectStatus(wh, 201);
    toId = wh.body.data.id;
    const p = await api.post('/api/products').set(auth(ADMIN_A)).send({
      sku: `TRF-${Date.now()}`, name: 'Producto transferencia (test)', cost: 10, price: 20, taxRate: 21,
    });
    expectStatus(p, 201);
    productId = p.body.data.id;
    expectStatus(await api.post('/api/stock/movement').set(auth(ADMIN_A)).send({
      productId, warehouseId: fromId, type: 'ADJUSTMENT_IN', quantity: 10,
    }), 201);
  });

  it('mueve la cantidad y guarda el motivo en la salida y en la entrada', async () => {
    const res = await api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({
      productId, fromWarehouseId: fromId, toWarehouseId: toId, quantity: 4, reason: 'Reposición de góndola',
    });
    expect(res.status).toBe(200);
    expect(await stockIn(fromId)).toBe(6);
    expect(await stockIn(toId)).toBe(4);
    const movs = await movements();
    expect(movs).toHaveLength(2);
    expect(movs).toEqual(expect.arrayContaining([
      { type: 'TRANSFER_OUT', warehouseId: fromId, reason: 'Reposición de góndola' },
      { type: 'TRANSFER_IN', warehouseId: toId, reason: 'Reposición de góndola' },
    ]));
  });

  it('sin motivo deja un texto en castellano', async () => {
    const res = await api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({
      productId, fromWarehouseId: fromId, toWarehouseId: toId, quantity: 1, reason: '  ',
    });
    expect(res.status).toBe(200);
    const byType = Object.fromEntries((await movements()).slice(2).map((m) => [m.type, m.reason]));
    expect(byType).toEqual({
      TRANSFER_OUT: 'Transferencia a otro almacén',
      TRANSFER_IN: 'Transferencia desde otro almacén',
    });
  });

  it('no deja sacar más de lo que hay en el origen', async () => {
    const res = await api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({
      productId, fromWarehouseId: fromId, toWarehouseId: toId, quantity: 50,
    });
    expect(res.status).toBe(400);
    expect(await stockIn(fromId)).toBe(5);
  });
  it('no transfiere lo reservado para entregas pendientes', async () => {
    const p = await api.post('/api/products').set(auth(ADMIN_A)).send({
      sku: `TRF-R-${Date.now()}`, name: 'Producto reservado (test)', cost: 10, price: 20, taxRate: 21,
    });
    expectStatus(p, 201);
    const pid = p.body.data.id as string;
    expectStatus(await api.post('/api/stock/movement').set(auth(ADMIN_A)).send({
      productId: pid, warehouseId: fromId, type: 'ADJUSTMENT_IN', quantity: 10,
    }), 201);
    const customer = await api.post('/api/customers').set(auth(ADMIN_A)).send({ name: `Cliente reserva ${Date.now()}` });
    expectStatus(customer, 201);
    // Una orden de pedido con reserva retiene 6 de las 10 unidades.
    expectStatus(await api.post('/api/orden-pedidos').set(auth(ADMIN_A)).send({
      customerId: customer.body.data.id, saleCondition: 'CONTADO', stockBehavior: 'RESERVE', warehouseId: fromId,
      items: [{ productId: pid, description: 'Producto reservado (test)', quantity: 6, unitPrice: 20, taxRate: 21, subtotal: 120, taxAmount: 25.2, total: 145.2 }],
    }), 201);

    const transfer = (quantity: number) => api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({
      productId: pid, fromWarehouseId: fromId, toWarehouseId: toId, quantity,
    });
    const blocked = await transfer(5);
    expect(blocked.status).toBe(400);
    expect(blocked.body.message).toMatch(/disponible 4 \(6 reservado/);
    expect((await transfer(4)).status).toBe(200);
  });

  it('transfiere cantidades con decimales (productos por kilo)', async () => {
    const res = await api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({
      productId, fromWarehouseId: fromId, toWarehouseId: toId, quantity: 1.5,
    });
    expect(res.status).toBe(200);
    expect(await stockIn(fromId)).toBe(3.5);
  });
});
