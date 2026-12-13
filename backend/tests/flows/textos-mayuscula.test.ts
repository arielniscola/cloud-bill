import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';

/**
 * "Textos en mayúscula" por empresa: al activarla se convierte lo ya cargado y
 * las altas siguientes se guardan en mayúscula; notas/observaciones no se tocan
 * y las demás empresas no se ven afectadas. Usa una empresa propia para no
 * alterar los datos que esperan los otros archivos de test.
 */
describe('Textos en mayúscula (config por empresa)', () => {
  const COMPANY_C = 'cccccccc-0000-4000-8000-00000000000c';
  const ADMIN_C = { id: 'cccccccc-0000-4000-8000-0000000000c1', username: 'admin_c_upper', role: 'ADMIN' as const, companyId: COMPANY_C };

  beforeAll(async () => {
    await prisma.$executeRaw`
      INSERT INTO "companies" (id, name, "updatedAt") VALUES (${COMPANY_C}, 'Empresa C (test)', NOW())
      ON CONFLICT (id) DO NOTHING`;
    await prisma.$executeRaw`
      INSERT INTO "users" (id, username, name, password, role, "companyId", "isActive", "updatedAt")
      VALUES (${ADMIN_C.id}, ${ADMIN_C.username}, 'Admin C', 'x', 'ADMIN', ${COMPANY_C}, true, NOW())
      ON CONFLICT (id) DO NOTHING`;
  });

  it('convierte lo existente al activarla y normaliza las altas siguientes', async () => {
    const C = ADMIN_C;
    const sku = `UP-${Date.now()}`;

    // Opción apagada: se guarda como se escribe (salvo el nombre del cliente, siempre en mayúscula).
    const product = await api.post('/api/products').set(auth(C)).send({ sku, name: 'Tornillo chico', cost: 1, price: 2, taxRate: 21 });
    expectStatus(product, 201);
    expect(product.body.data.name).toBe('Tornillo chico');
    const brand = await api.post('/api/brands').set(auth(C)).send({ name: 'marca vieja' });
    expectStatus(brand, 201);
    const customer = await api.post('/api/customers').set(auth(C))
      .send({ name: 'Cliente uno', address: 'calle falsa 123', notes: 'nota en minúscula' });
    expectStatus(customer, 201);
    expect(customer.body.data.name).toBe('CLIENTE UNO');
    expect(customer.body.data.address).toBe('calle falsa 123');

    // Activar: convierte lo existente.
    const on = await api.put('/api/app-settings').set(auth(C)).send({ uppercaseTexts: true });
    expectStatus(on, 200);
    expect(on.body.data.uppercaseTexts).toBe(true);
    expect(on.body.data.uppercasedRows).toBeGreaterThanOrEqual(3);

    const p = await prisma.product.findUnique({ where: { id: product.body.data.id } });
    expect(p?.name).toBe('TORNILLO CHICO');
    const b = await prisma.brand.findUnique({ where: { id: brand.body.data.id } });
    expect(b?.name).toBe('MARCA VIEJA');
    const c = await prisma.customer.findUnique({ where: { id: customer.body.data.id } });
    expect(c?.address).toBe('CALLE FALSA 123');
    expect(c?.notes).toBe('nota en minúscula');

    // Altas y ediciones nuevas.
    const rubro = await api.post('/api/rubros').set(auth(C)).send({ name: 'ferretería' });
    expectStatus(rubro, 201);
    expect(rubro.body.data.name).toBe('FERRETERÍA');
    const upd = await api.put(`/api/products/${product.body.data.id}`).set(auth(C)).send({ name: 'Tornillo grande', description: 'descripción libre' });
    expectStatus(upd, 200);
    expect(upd.body.data.name).toBe('TORNILLO GRANDE');
    expect(upd.body.data.description).toBe('descripción libre');

    const budget = await api.post('/api/budgets').set(auth(C)).send({
      customerId: customer.body.data.id, notes: 'obs en minúscula',
      items: [{ productId: product.body.data.id, description: 'tornillo grande x 10', quantity: 1, unitPrice: 2, taxRate: 21, subtotal: 2, taxAmount: 0.42, total: 2.42 }],
    });
    expectStatus(budget, 201);
    expect(budget.body.data.notes).toBe('obs en minúscula');
    const item = await prisma.budgetItem.findFirst({ where: { budgetId: budget.body.data.id } });
    expect(item?.description).toBe('TORNILLO GRANDE X 10');

    // Desactivar: lo nuevo vuelve a guardarse como se escribe.
    const off = await api.put('/api/app-settings').set(auth(C)).send({ uppercaseTexts: false });
    expectStatus(off, 200);
    const brand2 = await api.post('/api/brands').set(auth(C)).send({ name: 'marca libre' });
    expectStatus(brand2, 201);
    expect(brand2.body.data.name).toBe('marca libre');
  });

  it('no afecta a otras empresas', async () => {
    await api.put('/api/app-settings').set(auth(ADMIN_C)).send({ uppercaseTexts: true });
    const res = await api.post('/api/brands').set(auth(ADMIN_A)).send({ name: `marca de A ${Date.now()}` });
    expectStatus(res, 201);
    expect(res.body.data.name).toMatch(/^marca de A/);
    await api.put('/api/app-settings').set(auth(ADMIN_C)).send({ uppercaseTexts: false });
  });
});
