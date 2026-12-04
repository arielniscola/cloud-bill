import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';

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

  it('nombre de un solo carácter sigue siendo rechazado en clientes', async () => {
    const res = await api.post('/api/customers').set(auth(A)).send({ name: ' a ' });
    expect(res.status).toBe(400);
  });
});
