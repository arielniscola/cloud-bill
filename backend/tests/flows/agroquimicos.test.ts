import { api, auth, expectStatus, ensureDefaultWarehouse } from '../helpers';
import { ADMIN_A, COMPANY_A, OWNER_A, SELLER_A } from '../fixtures';
import prisma from '../../src/infrastructure/database/prisma';
import { invalidateModuleCache } from '../../src/infrastructure/http/middlewares/moduleMiddleware';

const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/**
 * Módulo agroquímicos: banda toxicológica SENASA por producto; las bandas que
 * la empresa marca exigen lote + vencimiento en cada ingreso de stock. Sin el
 * módulo (aunque la empresa tenga 'ALL') todo se comporta como siempre.
 */
describe('Módulo agroquímicos: banda toxicológica → lote obligatorio', () => {
  let warehouseId: string;
  let supplierId: string;

  const setModules = async (value: string) => {
    await prisma.$executeRaw`UPDATE companies SET "enabledModules" = ${value} WHERE id = ${COMPANY_A}`;
    invalidateModuleCache(COMPANY_A);
  };
  const createProduct = async (name: string, toxicBand: string | null) => {
    const res = await api.post('/api/products').set(auth(ADMIN_A)).send({
      sku: `AGRO-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name, cost: 10, price: 20, taxRate: 21,
      ...(toxicBand ? { toxicBand } : {}),
    });
    expectStatus(res, 201);
    return res.body.data as { id: string; trackLots: boolean; toxicBand: string | null };
  };
  const ajusteIn = (productId: string, quantity: number, lot?: { lotNumber: string; expiresAt: string | null }) =>
    api.post('/api/stock/movement').set(auth(ADMIN_A)).send({
      productId, warehouseId, type: 'ADJUSTMENT_IN', quantity,
      ...(lot ? { lots: [{ ...lot, quantity }] } : {}),
    });
  const remitoCompra = (productId: string, quantity: number, lot?: { lotNumber: string; expiresAt: string }) =>
    api.post('/api/purchase-remitos').set(auth(ADMIN_A)).send({
      supplierId, warehouseId,
      items: [{ productId, description: 'Herbicida (test)', quantity, unitPrice: 10, ...(lot ?? {}) }],
    });

  beforeAll(async () => {
    warehouseId = await ensureDefaultWarehouse(ADMIN_A);
    const supplier = await api.post('/api/suppliers').set(auth(ADMIN_A)).send({ name: `Proveedor agro ${Date.now()}` });
    expectStatus(supplier, 201);
    supplierId = supplier.body.data.id;
  });

  afterAll(async () => {
    await setModules('ALL');
    await prisma.$executeRaw`UPDATE companies SET "agroLotBands" = NULL WHERE id = ${COMPANY_A}`;
  });

  describe('sin el módulo (empresa con ALL)', () => {
    beforeAll(() => setModules('ALL'));

    it('la configuración no está disponible', async () => {
      expectStatus(await api.get('/api/agro/settings').set(auth(ADMIN_A)), 403);
    });

    it('la banda se ignora y el producto entra sin lote como siempre', async () => {
      const p = await createProduct('Sin módulo (test)', 'IA');
      expect(p.toxicBand).toBeNull();
      expect(p.trackLots).toBe(false);
      expectStatus(await ajusteIn(p.id, 5), 201);
    });

    it('la importación ignora la columna banda (aunque traiga un valor inválido)', async () => {
      const sku = `IMP-OFF-${Date.now()}`;
      const res = await api.post('/api/products/import').set(auth(ADMIN_A)).send({
        csv: ['sku,nombre,costo,precio,banda', `${sku},Sin módulo importado,10,20,Ia`, `${sku}-2,Sin módulo 2,10,20,rojo`].join('\n'),
      });
      expectStatus(res, 200);
      expect(res.body.data).toMatchObject({ created: 2, skipped: 0 });
      const rows = await prisma.$queryRaw<{ toxicBand: string | null; trackLots: boolean }[]>`
        SELECT "toxicBand", "trackLots" FROM products WHERE sku = ${sku} AND "companyId" = ${COMPANY_A}`;
      expect(rows[0]).toMatchObject({ toxicBand: null, trackLots: false });
    });
  });

  describe('con el módulo activo', () => {
    let strictId: string;   // banda Ia (exige lote por defecto)
    let freeId: string;     // banda IV (la sacamos de las que exigen)

    beforeAll(async () => {
      await setModules('ventas,catalogo,compras,finanzas,agroquimicos');
    });

    it('por defecto todas las bandas exigen lote; se configura cuáles', async () => {
      const get = await api.get('/api/agro/settings').set(auth(ADMIN_A));
      expectStatus(get, 200);
      expect(get.body.data.lotBands).toEqual(['IA', 'IB', 'II', 'III', 'IV']);
      expect(get.body.data.bands).toHaveLength(5);

      expectStatus(await api.put('/api/agro/settings').set(auth(SELLER_A)).send({ lotBands: ['IA'] }), 403);
      expectStatus(await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: ['XX'] }), 400);

      const put = await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: ['IA', 'IB', 'II'] });
      expectStatus(put, 200);
      expect(put.body.data.lotBands).toEqual(['IA', 'IB', 'II']);
    });

    it('una banda que exige lote fuerza stock + lotes en el producto', async () => {
      const strict = await createProduct('Banda Ia (test)', 'IA');
      expect(strict.toxicBand).toBe('IA');
      expect(strict.trackLots).toBe(true);
      strictId = strict.id;

      const free = await createProduct('Banda IV (test)', 'IV');
      expect(free.toxicBand).toBe('IV');
      expect(free.trackLots).toBe(false);
      freeId = free.id;
    });

    it('el ingreso de un producto estricto sin lote o sin vencimiento se rechaza', async () => {
      const sinLote = await ajusteIn(strictId, 5);
      expectStatus(sinLote, 400);
      expect(sinLote.body.message).toMatch(/lote y vencimiento/);
      expectStatus(await ajusteIn(strictId, 5, { lotNumber: 'L-1', expiresAt: null }), 400);
      expectStatus(await ajusteIn(strictId, 5, { lotNumber: 'S/L', expiresAt: day(30) }), 400);
      expectStatus(await remitoCompra(strictId, 5), 400);
    });

    it('con lote y vencimiento entra al lote; una banda que no exige sigue libre', async () => {
      expectStatus(await ajusteIn(strictId, 5, { lotNumber: 'L-1', expiresAt: day(30) }), 201);
      expectStatus(await remitoCompra(strictId, 3, { lotNumber: 'L-2', expiresAt: day(60) }), 201);
      expectStatus(await ajusteIn(freeId, 5), 201);

      const lots = await api.get('/api/stock/lots').query({ productId: strictId, warehouseId, withStock: 'false' }).set(auth(ADMIN_A));
      expectStatus(lots, 200);
      expect(Object.fromEntries(lots.body.data.map((l: { lotNumber: string; quantity: number }) => [l.lotNumber, Number(l.quantity)])))
        .toEqual({ 'L-1': 5, 'L-2': 3 });
    });

    it('la compra directa (sin remito) de un producto estricto se rechaza sin crear nada', async () => {
      const res = await api.post('/api/purchases').set(auth(ADMIN_A)).send({
        supplierId, warehouseId, type: 'FACTURA_A',
        items: [{ productId: strictId, description: 'Herbicida (test)', quantity: 2, unitPrice: 10, taxRate: 21 }],
      });
      expectStatus(res, 400);
      expect(res.body.message).toMatch(/remito de compra/);
    });

    it('al sumar una banda a las que exigen lote, sus productos pasan a llevar lotes', async () => {
      const put = await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: ['IA', 'IB', 'II', 'IV'] });
      expectStatus(put, 200);
      expect(put.body.data.productsUpdated).toBeGreaterThanOrEqual(1);

      const p = await api.get(`/api/products/${freeId}`).set(auth(ADMIN_A));
      expect(p.body.data.trackLots).toBe(true);
      // El stock que tenía quedó en S/L; de acá en más exige lote.
      expectStatus(await ajusteIn(freeId, 1), 400);
    });

    it('la NC con origen devuelve la mercadería a los lotes que entregó la factura', async () => {
      const p = await createProduct('Insecticida Ia NC (test)', 'IA');
      expectStatus(await ajusteIn(p.id, 5, { lotNumber: 'NC-CERCA', expiresAt: day(10) }), 201);
      expectStatus(await ajusteIn(p.id, 5, { lotNumber: 'NC-LEJOS', expiresAt: day(90) }), 201);
      const lotsOf = async () => {
        const r = await api.get('/api/stock/lots').query({ productId: p.id, warehouseId, withStock: 'false' }).set(auth(ADMIN_A));
        expectStatus(r, 200);
        return Object.fromEntries(r.body.data.map((l: { lotNumber: string; quantity: number }) => [l.lotNumber, Number(l.quantity)]));
      };
      const lejosId = (await api.get('/api/stock/lots').query({ productId: p.id, warehouseId, withStock: 'false' }).set(auth(ADMIN_A)))
        .body.data.find((l: { lotNumber: string }) => l.lotNumber === 'NC-LEJOS').id;

      const customer = await api.post('/api/customers').set(auth(ADMIN_A)).send({ name: 'Cliente agro NC (test)', saleCondition: 'CUENTA_CORRIENTE' });
      expectStatus(customer, 201);
      const emit = async (body: Record<string, unknown>, quantity: number, lots?: unknown) => {
        const created = await api.post('/api/invoices').set(auth(ADMIN_A)).send({
          type: 'FACTURA_B', customerId: customer.body.data.id, saleCondition: 'CUENTA_CORRIENTE', ...body,
          items: [{ productId: p.id, quantity, unitPrice: 100, taxRate: 21, ...(lots ? { lots } : {}) }],
        });
        expectStatus(created, 201);
        expectStatus(await api.patch(`/api/invoices/${created.body.data.id}/status`).set(auth(ADMIN_A)).send({ status: 'ISSUED' }), 200);
        return created.body.data as { id: string };
      };

      // La factura saca 4 del lote elegido (el que vence más lejos).
      const inv = await emit({}, 4, [{ lotId: lejosId, quantity: 4 }]);
      expect(await lotsOf()).toMatchObject({ 'NC-CERCA': 5, 'NC-LEJOS': 1 });

      // NC por 3: vuelve a NC-LEJOS, no a S/L ni al lote FEFO.
      await emit({ type: 'NOTA_CREDITO_B', originInvoiceId: inv.id }, 3);
      expect(await lotsOf()).toMatchObject({ 'NC-CERCA': 5, 'NC-LEJOS': 4 });

      // Otra NC por la unidad restante: descuenta lo que ya devolvió la primera
      // y vuelve al mismo lote. Nada cae en S/L.
      await emit({ type: 'NOTA_CREDITO_B', originInvoiceId: inv.id }, 1);
      const final = await lotsOf();
      expect(final).toMatchObject({ 'NC-CERCA': 5, 'NC-LEJOS': 5 });
      expect(final['S/L'] ?? 0).toBe(0);
    });

    it('conteo físico: el sobrante exige lote y vencimiento; el faltante sale por FEFO', async () => {
      const p = await createProduct('Fungicida Ia conteo (test)', 'IA');
      expectStatus(await ajusteIn(p.id, 10, { lotNumber: 'CT-1', expiresAt: day(30) }), 201);
      const lotsOf = async () => {
        const r = await api.get('/api/stock/lots').query({ productId: p.id, warehouseId, withStock: 'false' }).set(auth(ADMIN_A));
        expectStatus(r, 200);
        return Object.fromEntries(r.body.data.map((l: { lotNumber: string; quantity: number }) => [l.lotNumber, Number(l.quantity)]));
      };
      const count = (newQuantity: number, lots?: unknown) =>
        api.post('/api/stock/bulk-adjust').set(auth(ADMIN_A)).send({
          warehouseId, reason: 'Conteo (test)', items: [{ productId: p.id, newQuantity, ...(lots ? { lots } : {}) }],
        });

      const sinLote = await count(12);
      expectStatus(sinLote, 400);
      expect(sinLote.body.message).toMatch(/lote y vencimiento/);
      expect(await lotsOf()).toEqual({ 'CT-1': 10 }); // no se aplicó nada

      expect([200, 201]).toContain((await count(12, [{ lotNumber: 'CT-2', expiresAt: day(120), quantity: 2 }])).status);
      expect(await lotsOf()).toEqual({ 'CT-1': 10, 'CT-2': 2 });

      // Faltante: sale del que vence antes, sin pedir lote.
      expect([200, 201]).toContain((await count(9)).status);
      expect(await lotsOf()).toEqual({ 'CT-1': 7, 'CT-2': 2 });

      // La lista por depósito trae la banda (la pantalla de conteo la usa).
      const wh = await api.get(`/api/stock/warehouse/${warehouseId}`).set(auth(ADMIN_A));
      const row = wh.body.data.find((s: { productId: string }) => s.productId === p.id);
      expect(row.product).toMatchObject({ toxicBand: 'IA', trackLots: true });
    });

    const lotsOfIn = async (productId: string, whId: string) => {
      const r = await api.get('/api/stock/lots').query({ productId, warehouseId: whId, withStock: 'false' }).set(auth(ADMIN_A));
      expectStatus(r, 200);
      return Object.fromEntries(r.body.data.map((l: { lotNumber: string; quantity: number; expiresAt: string | null }) =>
        [l.lotNumber, { qty: Number(l.quantity), exp: l.expiresAt ? String(l.expiresAt).slice(0, 10) : null }]));
    };

    it('transferencia: el lote viaja con número y vencimiento; el stock viejo en S/L también se puede mover', async () => {
      const wh2 = await api.post('/api/warehouses').set(auth(ADMIN_A)).send({ name: `Depósito agro ${Date.now()}` });
      expectStatus(wh2, 201);
      const toId = wh2.body.data.id as string;
      const transfer = (productId: string, quantity: number) =>
        api.post('/api/stock/transfer').set(auth(ADMIN_A)).send({ productId, fromWarehouseId: warehouseId, toWarehouseId: toId, quantity });

      const p = await createProduct('Herbicida Ia transfer (test)', 'IA');
      expectStatus(await ajusteIn(p.id, 6, { lotNumber: 'TR-1', expiresAt: day(45) }), 201);
      expect([200, 201]).toContain((await transfer(p.id, 4)).status);
      expect(await lotsOfIn(p.id, toId)).toEqual({ 'TR-1': { qty: 4, exp: day(45) } });
      expect((await lotsOfIn(p.id, warehouseId))['TR-1'].qty).toBe(2);

      // freeId tiene stock en S/L de antes de exigir lote: moverlo de depósito no
      // es un ingreso nuevo, no tiene que trabarse.
      const moved = await transfer(freeId, 1);
      expect([200, 201]).toContain(moved.status);
      expect((await lotsOfIn(freeId, toId))['S/L'].qty).toBe(1);
    });

    it('un lote vencido solo avisa: la venta no se bloquea', async () => {
      const p = await createProduct('Fungicida Ia vencido (test)', 'IA');
      expectStatus(await ajusteIn(p.id, 3, { lotNumber: 'VENC-1', expiresAt: day(-10) }), 201);
      const lotId = (await api.get('/api/stock/lots').query({ productId: p.id, warehouseId, withStock: 'false' }).set(auth(ADMIN_A)))
        .body.data[0].id;
      const customer = await api.post('/api/customers').set(auth(ADMIN_A)).send({ name: 'Cliente agro vencido (test)', saleCondition: 'CUENTA_CORRIENTE' });
      expectStatus(customer, 201);
      const inv = await api.post('/api/invoices').set(auth(ADMIN_A)).send({
        type: 'FACTURA_B', customerId: customer.body.data.id, saleCondition: 'CUENTA_CORRIENTE',
        items: [{ productId: p.id, quantity: 2, unitPrice: 100, taxRate: 21, lots: [{ lotId, quantity: 2 }] }],
      });
      expectStatus(inv, 201);
      expectStatus(await api.patch(`/api/invoices/${inv.body.data.id}/status`).set(auth(ADMIN_A)).send({ status: 'ISSUED' }), 200);
      expect((await lotsOfIn(p.id, warehouseId))['VENC-1'].qty).toBe(1);
    });

    it('anular el remito de compra saca la mercadería del lote que había ingresado', async () => {
      const p = await createProduct('Insecticida Ia anulación (test)', 'IA');
      const rem = await remitoCompra(p.id, 4, { lotNumber: 'AN-1', expiresAt: day(80) });
      expectStatus(rem, 201);
      expect((await lotsOfIn(p.id, warehouseId))['AN-1'].qty).toBe(4);
      // El dueño anula sin pedir aprobación (al ADMIN le pediría motivo y quedaría pendiente).
      const cancel = await api.post(`/api/purchase-remitos/${rem.body.data.id}/cancel`).set(auth(OWNER_A)).send({});
      expect([200, 201]).toContain(cancel.status);
      const after = await lotsOfIn(p.id, warehouseId);
      expect(after['AN-1']?.qty ?? 0).toBe(0);
      expect(after['S/L']?.qty ?? 0).toBe(0);
    });

    it('si ninguna banda exige lote, el producto con banda ingresa sin lote', async () => {
      expectStatus(await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: [] }), 200);
      const p = await createProduct('Banda Ia sin exigencia (test)', 'IA');
      expect(p).toMatchObject({ toxicBand: 'IA', trackLots: false });
      expectStatus(await ajusteIn(p.id, 2), 201);
      expectStatus(await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: ['IA', 'IB', 'II', 'IV'] }), 200);
    });

    it('quitar la banda deja el producto como uno común con lotes opcionales', async () => {
      const upd = await api.put(`/api/products/${strictId}`).set(auth(ADMIN_A)).send({ toxicBand: null });
      expectStatus(upd, 200);
      expect(upd.body.data.toxicBand).toBeNull();
      expectStatus(await ajusteIn(strictId, 1), 201); // va a S/L, como cualquier producto con lotes
    });

    it('la importación asigna la banda (fuerza lotes si exige), la quita o la deja igual', async () => {
      expectStatus(await api.put('/api/agro/settings').set(auth(ADMIN_A)).send({ lotBands: ['IA', 'IB', 'II'] }), 200);
      const k = `IMP-${Date.now()}`;
      const csv = [
        'sku,nombre,costo,precio,banda',
        `${k}-1,Herbicida importado,10,20,Clase Ib`,
        `${k}-2,Fungicida importado,10,20,verde`,
        `${k}-3,Insecticida importado,10,20,rojo`,   // ambiguo (Ia o Ib) → error de fila
        `${k}-4,Coadyuvante importado,10,20,`,
      ].join('\n');
      const res = await api.post('/api/products/import').set(auth(ADMIN_A)).send({ csv });
      expectStatus(res, 200);
      expect(res.body.data).toMatchObject({ created: 3, skipped: 1 });
      expect(res.body.data.errors[0]).toMatchObject({ row: 4 });

      const bySku = async (sku: string) => (await prisma.$queryRaw<{ id: string; toxicBand: string | null; trackLots: boolean }[]>`
        SELECT id, "toxicBand", "trackLots" FROM products WHERE sku = ${sku} AND "companyId" = ${COMPANY_A}`)[0];
      expect(await bySku(`${k}-1`)).toMatchObject({ toxicBand: 'IB', trackLots: true });
      expect(await bySku(`${k}-2`)).toMatchObject({ toxicBand: 'IV', trackLots: false });
      expect(await bySku(`${k}-4`)).toMatchObject({ toxicBand: null });

      // Re-importar: vacía no toca la banda; "sin banda" la quita.
      const again = await api.post('/api/products/import').set(auth(ADMIN_A)).send({
        csv: ['sku,nombre,costo,precio,banda', `${k}-1,Herbicida importado,10,20,`, `${k}-2,Fungicida importado,10,20,sin banda`].join('\n'),
      });
      expect(again.body.data).toMatchObject({ updated: 2, skipped: 0 });
      expect(await bySku(`${k}-1`)).toMatchObject({ toxicBand: 'IB' });
      expect(await bySku(`${k}-2`)).toMatchObject({ toxicBand: null });
    });
  });
});
