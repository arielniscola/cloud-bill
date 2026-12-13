import { api, auth, expectStatus } from '../helpers';
import { ADMIN_A } from '../fixtures';

/**
 * 1. El Libro IVA de ventas solo filtraba las anuladas: un borrador (nunca
 *    emitido) aparecía e inflaba el débito fiscal.
 * 2. Los movimientos de cuenta corriente se guardaban con los códigos internos
 *    («Pago BANK_TRANSFER - FACTURA_A …») y así se mostraban al usuario.
 */
describe('Libro IVA sin borradores y descripciones legibles en la cuenta corriente', () => {
  let customerId: string;
  let productId: string;
  let issuedId: string;
  let draftId: string;

  const newInvoice = (saleCondition: 'CONTADO' | 'CUENTA_CORRIENTE') =>
    api.post('/api/invoices').set(auth(ADMIN_A)).send({
      type: 'FACTURA_A',
      customerId,
      saleCondition,
      items: [{ productId, quantity: 2, unitPrice: 1000, taxRate: 21 }],
    });

  beforeAll(async () => {
    const stamp = Date.now();
    const customer = await api.post('/api/customers').set(auth(ADMIN_A)).send({
      name: `Cliente IVA ${stamp}`, taxCondition: 'RESPONSABLE_INSCRIPTO', saleCondition: 'CUENTA_CORRIENTE',
    });
    expectStatus(customer, 201);
    customerId = customer.body.data.id;

    const product = await api.post('/api/products').set(auth(ADMIN_A)).send({
      sku: `IVA-${stamp}`, name: 'Producto libro IVA (test)', cost: 500, price: 1000, taxRate: 21, trackStock: false,
    });
    expectStatus(product, 201);
    productId = product.body.data.id;

    const issued = await newInvoice('CUENTA_CORRIENTE');
    expectStatus(issued, 201);
    issuedId = issued.body.data.id;
    expectStatus(await api.patch(`/api/invoices/${issuedId}/status`).set(auth(ADMIN_A)).send({ status: 'ISSUED' }), 200);

    const draft = await newInvoice('CUENTA_CORRIENTE');
    expectStatus(draft, 201);
    draftId = draft.body.data.id;
    expect(draft.body.data.status).toBe('DRAFT');
  });

  const ventasDelMes = async () => {
    const now = new Date();
    const res = await api.get('/api/iva/ventas')
      .query({ year: now.getFullYear(), month: now.getMonth() + 1 })
      .set(auth(ADMIN_A));
    expectStatus(res, 200);
    return (res.body.data as { invoiceId: string }[]).map((r) => r.invoiceId);
  };

  it('el libro IVA de ventas incluye la factura emitida y excluye el borrador', async () => {
    const ids = await ventasDelMes();
    expect(ids).toContain(issuedId);
    expect(ids).not.toContain(draftId);
  });

  it('la exportación CSV del libro tampoco incluye el borrador', async () => {
    const [issued, draft] = await Promise.all([
      api.get(`/api/invoices/${issuedId}`).set(auth(ADMIN_A)),
      api.get(`/api/invoices/${draftId}`).set(auth(ADMIN_A)),
    ]);
    const now = new Date();
    const res = await api.get('/api/iva/ventas/export')
      .query({ year: now.getFullYear(), month: now.getMonth() + 1 })
      .set(auth(ADMIN_A));
    expectStatus(res, 200);
    expect(res.text).toContain(issued.body.data.number);
    expect(res.text).not.toContain(draft.body.data.number);
  });

  it('los movimientos de la cuenta corriente usan rótulos y no códigos internos', async () => {
    const pay = await api.post(`/api/invoices/${issuedId}/pay`).set(auth(ADMIN_A))
      .send({ amount: 500, paymentMethod: 'BANK_TRANSFER' });
    expect([200, 201]).toContain(pay.status);

    const res = await api.get(`/api/current-accounts/customer/${customerId}/movements`)
      .query({ limit: 50 })
      .set(auth(ADMIN_A));
    expectStatus(res, 200);
    const descriptions: string[] = res.body.data.map((m: { description: string }) => m.description);

    expect(descriptions.some((d) => d.startsWith('Factura A '))).toBe(true);
    expect(descriptions.some((d) => d.startsWith('Pago Transferencia bancaria - Factura A '))).toBe(true);
    for (const d of descriptions) expect(d).not.toMatch(/FACTURA_|BANK_TRANSFER/);
  });
});
