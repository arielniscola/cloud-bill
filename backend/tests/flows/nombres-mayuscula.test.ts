import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A, ADMIN_B, COMPANY_B } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';

/**
 * Nombres de clientes y proveedores normalizados en mayúscula (alta y edición),
 * y la venta sin cliente cae en el genérico "CONSUMIDOR FINAL".
 */
describe('Nombres de clientes/proveedores en mayúscula', () => {
  const A = ADMIN_A;

  it('cliente: alta y edición guardan el nombre en mayúscula (y sin espacios extremos)', async () => {
    const res = await api.post('/api/customers').set(auth(A)).send({ name: '  Juan Pérez sa (test) ' });
    expectStatus(res, 201);
    expect(res.body.data.name).toBe('JUAN PÉREZ SA (TEST)');

    const upd = await api.put(`/api/customers/${res.body.data.id}`).set(auth(A)).send({ name: 'María Gómez (test)' });
    expectStatus(upd, 200);
    expect(upd.body.data.name).toBe('MARÍA GÓMEZ (TEST)');
  });

  it('proveedor: alta y edición guardan la razón social en mayúscula', async () => {
    const res = await api.post('/api/suppliers').set(auth(A)).send({ name: 'Distribuidora del sur (test)' });
    expectStatus(res, 201);
    expect(res.body.data.name).toBe('DISTRIBUIDORA DEL SUR (TEST)');

    const upd = await api.put(`/api/suppliers/${res.body.data.id}`).set(auth(A)).send({ name: 'Otra razón (test)' });
    expectStatus(upd, 200);
    expect(upd.body.data.name).toBe('OTRA RAZÓN (TEST)');
  });

  it('la venta sin cliente reusa el genérico "Consumidor Final" creado antes de la migración (no lo duplica)', async () => {
    const B = ADMIN_B;
    const legacy = await prisma.customer.create({
      data: { companyId: COMPANY_B, name: 'Consumidor Final', taxCondition: 'CONSUMIDOR_FINAL', taxId: null, saleCondition: 'CONTADO' },
    });
    const product = await api.post('/api/products').set(auth(B)).send({ sku: `CF-${Date.now()}`, name: 'Producto CF (test)', cost: 10, price: 100, taxRate: 21 });
    expectStatus(product, 201);

    const inv = await api.post('/api/invoices').set(auth(B)).send({
      type: 'FACTURA_C', saleCondition: 'CONTADO', stockBehavior: 'DISCOUNT',
      items: [{ productId: product.body.data.id, quantity: 1, unitPrice: 100, taxRate: 21 }],
    });
    expectStatus(inv, 201);
    expect(inv.body.data.customerId).toBe(legacy.id);
    const generics = await prisma.customer.count({
      where: { companyId: COMPANY_B, name: { equals: 'consumidor final', mode: 'insensitive' }, taxId: null },
    });
    expect(generics).toBe(1);
  });

  it('nombre de un solo carácter sigue siendo rechazado en clientes', async () => {
    const res = await api.post('/api/customers').set(auth(A)).send({ name: ' a ' });
    expect(res.status).toBe(400);
  });
});
