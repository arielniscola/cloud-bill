import { api, auth, expectStatus, ensureDefaultWarehouse } from '../helpers';
import { ADMIN_A } from '../fixtures';

/**
 * Precio final con IVA cargado en la línea: el formulario guarda el unitario
 * NETO con 6 decimales (precio / 1,21). El comprobante tiene que cerrar con el
 * precio final exacto (neto + IVA = final × cantidad) y no moverse al reabrir
 * y volver a guardar, que es lo que pasaba con el unitario truncado a 2
 * decimales.
 */
describe('Precio final con IVA → unitario neto congruente', () => {
  let customerId: string;
  let productId: string;

  // Misma fórmula que `unitPriceFromFinal` del frontend.
  const netFrom = (final: number, rate: number) => Math.round((final / (1 + rate / 100)) * 1e6) / 1e6;

  const CASES: Array<{ final: number; qty: number; rate: number }> = [
    { final: 1000, qty: 1, rate: 21 },
    { final: 1000, qty: 3, rate: 21 },
    { final: 1234.56, qty: 7, rate: 21 },
    { final: 99.99, qty: 12, rate: 10.5 },
    { final: 15500, qty: 2, rate: 27 },
  ];

  beforeAll(async () => {
    await ensureDefaultWarehouse(ADMIN_A);
    const customer = await api.post('/api/customers').set(auth(ADMIN_A))
      .send({ name: `Cliente precio final ${Date.now()}`, taxCondition: 'CONSUMIDOR_FINAL' });
    expectStatus(customer, 201);
    customerId = customer.body.data.id;
    const product = await api.post('/api/products').set(auth(ADMIN_A)).send({
      sku: `PFI-${Date.now()}`, name: 'Producto precio final (test)', cost: 10, price: 100, taxRate: 21, trackStock: false,
    });
    expectStatus(product, 201);
    productId = product.body.data.id;
  });

  it.each(CASES)('factura: final $final × $qty al $rate% cierra exacto y sobrevive el reguardado', async ({ final, qty, rate }) => {
    const expected = Math.round(final * qty * 100) / 100;
    const body = {
      type: 'FACTURA_B' as const,
      customerId,
      saleCondition: 'CONTADO' as const,
      items: [{ productId, quantity: qty, unitPrice: netFrom(final, rate), discountPct: 0, taxRate: rate }],
    };
    const created = await api.post('/api/invoices').set(auth(ADMIN_A)).send(body);
    expectStatus(created, 201);
    const inv = created.body.data;
    expect(Number(inv.total)).toBeCloseTo(expected, 2);
    // Neto + IVA = total (lo que exige ARCA)
    expect(Number(inv.subtotal) - Number(inv.discountAmount ?? 0) + Number(inv.taxAmount)).toBeCloseTo(Number(inv.total), 2);
    // El unitario se guardó con sus 6 decimales
    expect(Number(inv.items[0].unitPrice)).toBeCloseTo(netFrom(final, rate), 6);

    // Reabrir y guardar sin cambios
    const leida = (await api.get(`/api/invoices/${inv.id}`).set(auth(ADMIN_A))).body.data;
    const reenvio = await api.put(`/api/invoices/${inv.id}`).set(auth(ADMIN_A)).send({
      ...body,
      items: leida.items.map((it: any) => ({
        productId: it.productId, quantity: Number(it.quantity), unitPrice: Number(it.unitPrice),
        discountPct: Number(it.discountPct), taxRate: Number(it.taxRate),
      })),
    });
    expectStatus(reenvio, 200);
    expect(Number(reenvio.body.data.total)).toBeCloseTo(expected, 2);
  });

  it('orden de pedido: el unitario neto conserva sus decimales y el total cierra', async () => {
    const final = 1234.56, qty = 7, rate = 21;
    const unitPrice = netFrom(final, rate);
    const subtotal = unitPrice * qty;
    const taxAmount = subtotal * rate / 100;
    const created = await api.post('/api/orden-pedidos').set(auth(ADMIN_A)).send({
      customerId, saleCondition: 'CONTADO', stockBehavior: 'DISCOUNT',
      items: [{ productId, description: 'Producto precio final (test)', quantity: qty, unitPrice, taxRate: rate, subtotal, taxAmount, total: subtotal + taxAmount }],
    });
    expectStatus(created, 201);
    expect(Number(created.body.data.total)).toBeCloseTo(final * qty, 2);
    const op = (await api.get(`/api/orden-pedidos/${created.body.data.id}`).set(auth(ADMIN_A))).body.data;
    expect(Number(op.items[0].unitPrice)).toBeCloseTo(unitPrice, 6);
  });
});
