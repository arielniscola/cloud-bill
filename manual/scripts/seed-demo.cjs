// Crea la empresa de ejemplo del manual: «Supermercado La Esquina».
//
// Uso (con el backend corriendo en :3000):
//   node manual/scripts/seed-demo.cjs
//
// La empresa y su usuario se crean directo en la base (el alta de empresas es
// solo de SUPER_ADMIN); todo lo demás —productos, stock, clientes, ventas,
// cobros— pasa por la API, así los datos son los que generaría el sistema.
// Se puede volver a correr: cada etapa se saltea si sus datos ya están.
// Solo corre contra una base en localhost.
const path = require('path');
const { createRequire } = require('module');

const BACKEND = path.resolve(__dirname, '..', '..', 'backend');
const req = createRequire(path.join(BACKEND, 'package.json'));
req('dotenv').config({ path: path.join(BACKEND, '.env') });
const { PrismaClient } = req('@prisma/client');
const bcrypt = req('bcryptjs');

const { DEMO } = require('./demo-config.cjs');
const API = process.env.API_BASE || 'http://localhost:3000/api';

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '')) {
  console.error('DATABASE_URL no apunta a localhost: el seed de demo no corre contra otras bases.');
  process.exit(1);
}

// ── Dígitos verificadores, para que CUIT y códigos de barras sean válidos ──
function cuit(prefix, body) {
  const base = `${prefix}${String(body).padStart(8, '0')}`;
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = [...base].reduce((acc, d, i) => acc + Number(d) * w[i], 0);
  let v = 11 - (s % 11);
  if (v === 11) v = 0;
  if (v === 10) v = 9;
  return base + v;
}
function ean13(body12) {
  const s = [...body12].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return body12 + ((10 - (s % 10)) % 10);
}

let token = null;
async function api(method, p, body) {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json.data !== undefined ? json.data : json;
}

// ── Catálogo ───────────────────────────────────────────────────────────────
// Marcas inventadas: el manual no muestra marcas reales.
const CATEGORIES = ['Almacén', 'Lácteos', 'Bebidas', 'Limpieza', 'Perfumería', 'Panadería', 'Frutas y verduras', 'Fiambrería'];
const BRANDS = ['La Serena', 'Don Abel', 'Campo Verde', 'Brillo Sur', 'Río Claro'];

// [sku, nombre, categoría, marca, unidad, costo, margen %, IVA, stock inicial]
const PRODUCTS = [
  ['ALM-001', 'Yerba mate 1 kg',              'Almacén',           'Don Abel',    'UN', 2600, 35, 21,   48],
  ['ALM-002', 'Arroz largo fino 1 kg',        'Almacén',           'Campo Verde', 'UN', 950,  30, 21,   60],
  ['ALM-003', 'Fideos spaghetti 500 g',       'Almacén',           'Don Abel',    'UN', 720,  32, 21,   80],
  ['ALM-004', 'Aceite de girasol 1,5 L',      'Almacén',           'Campo Verde', 'UN', 2100, 28, 21,   36],
  ['ALM-005', 'Azúcar 1 kg',                  'Almacén',           'La Serena',   'UN', 880,  30, 21,   50],
  ['ALM-006', 'Harina 000 1 kg',              'Almacén',           'Campo Verde', 'UN', 640,  30, 10.5, 70],
  ['ALM-007', 'Café molido 250 g',            'Almacén',           'Río Claro',   'UN', 3100, 35, 21,   24],
  ['ALM-008', 'Galletitas de agua 300 g',     'Almacén',           'Don Abel',    'UN', 780,  35, 21,   40],
  ['LAC-001', 'Leche entera 1 L',             'Lácteos',           'La Serena',   'UN', 980,  25, 21,   96],
  ['LAC-002', 'Yogur bebible frutilla 1 L',   'Lácteos',           'La Serena',   'UN', 1450, 30, 21,   30],
  ['BEB-001', 'Gaseosa cola 2,25 L',          'Bebidas',           'Río Claro',   'UN', 1900, 35, 21,   54],
  ['BEB-002', 'Agua mineral sin gas 2 L',     'Bebidas',           'Río Claro',   'UN', 650,  40, 21,   72],
  ['LIM-001', 'Detergente 750 ml',            'Limpieza',          'Brillo Sur',  'UN', 1150, 38, 21,   30],
  ['LIM-002', 'Lavandina 1 L',                'Limpieza',          'Brillo Sur',  'UN', 520,  40, 21,   45],
  ['PER-001', 'Papel higiénico x4 rollos',    'Perfumería',        'Brillo Sur',  'UN', 1600, 35, 21,   40],
  ['PAN-001', 'Pan lactal blanco 550 g',      'Panadería',         'La Serena',   'UN', 1700, 30, 10.5, 20],
  ['FYV-001', 'Banana',                       'Frutas y verduras', null,          'KG', 900,  40, 10.5, 35],
  ['FYV-002', 'Papa',                         'Frutas y verduras', null,          'KG', 450,  45, 10.5, 60],
  ['FIA-001', 'Queso cremoso',                'Fiambrería',        'La Serena',   'KG', 6200, 35, 21,   12],
  ['SRV-001', 'Envío a domicilio',            null,                null,          'UN', 0,    100, 21,  null],
];

// precio = costo / (1 − margen): criterio de margen de todo el sistema.
const priceOf = (cost, margin) => (margin >= 100 ? 2500 : Math.round(cost / (1 - margin / 100)));

async function ensureCompany() {
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.$queryRaw`SELECT id FROM companies WHERE name = ${DEMO.companyName}`;
    if (existing.length) {
      console.log(`La empresa «${DEMO.companyName}» ya existe: se completan solo las etapas que falten.`);
      return;
    }
    const companyId = require('crypto').randomUUID();
    await prisma.$executeRaw`
      INSERT INTO companies (id, name, cuit, address, city, phone, email, "taxCondition", "updatedAt")
      VALUES (${companyId}, ${DEMO.companyName}, ${cuit('30', 71234567)}, 'Av. San Martín 1450', 'Córdoba',
              '351 422-1100', 'contacto@laesquina.example', 'RESPONSABLE_INSCRIPTO', NOW())`;
    const hash = await bcrypt.hash(DEMO.password, 10);
    await prisma.$executeRaw`
      INSERT INTO users (id, username, password, name, role, "companyId", "updatedAt")
      VALUES (${require('crypto').randomUUID()}, ${DEMO.username}, ${hash}, 'Laura Méndez', 'ADMIN', ${companyId}, NOW())`;
    console.log(`Empresa y usuario creados (${DEMO.username}).`);
  } finally {
    await prisma.$disconnect();
  }
}

// ── Etapa 1: catálogo, stock, clientes y ventas ────────────────────────────
async function seedVentas() {
  const warehouse = await api('POST', '/warehouses', { name: 'Salón de ventas', isDefault: true });
  const caja = await api('POST', '/cash-registers', { name: 'Caja 1' });

  const catId = {};
  for (const name of CATEGORIES) catId[name] = (await api('POST', '/categories', { name })).id;
  const brandId = {};
  for (const name of BRANDS) brandId[name] = (await api('POST', '/brands', { name })).id;

  const prod = {};
  let n = 0;
  for (const [sku, name, cat, brand, unit, cost, margin, taxRate, stock] of PRODUCTS) {
    const p = await api('POST', '/products', {
      sku, name, unit, cost, taxRate,
      price: priceOf(cost, margin),
      categoryId: cat ? catId[cat] : null,
      brandId: brand ? brandId[brand] : null,
      barcode: stock === null || unit === 'KG' ? null : ean13(`779${String(1234500 + ++n).padStart(9, '0')}`),
      trackStock: stock !== null,
    });
    prod[sku] = p;
    if (stock) {
      await api('POST', '/stock/movement', {
        productId: p.id, warehouseId: warehouse.id, type: 'ADJUSTMENT_IN', quantity: stock, reason: 'Stock inicial',
      });
    }
  }
  console.log(`${PRODUCTS.length} productos con stock inicial.`);

  const almacen = await api('POST', '/customers', {
    name: 'Almacén Don Pepe', taxId: cuit('20', 28456789), taxCondition: 'RESPONSABLE_INSCRIPTO',
    saleCondition: 'CUENTA_CORRIENTE', address: 'Bv. Illia 320', city: 'Córdoba', phone: '351 555-0142',
  });
  const bar = await api('POST', '/customers', {
    name: 'Bar El Faro', taxId: cuit('30', 70987654), taxCondition: 'RESPONSABLE_INSCRIPTO',
    saleCondition: 'CUENTA_CORRIENTE', address: 'Duarte Quirós 890', city: 'Córdoba',
  });
  await api('POST', '/customers', {
    name: 'María Gómez', taxId: cuit('27', 33111222), taxCondition: 'MONOTRIBUTISTA',
    saleCondition: 'CONTADO', city: 'Córdoba', email: 'maria.gomez@example.com',
  });

  const line = (sku, quantity) => ({
    productId: prod[sku].id, quantity, unitPrice: Number(prod[sku].price), discountPct: 0, taxRate: Number(prod[sku].taxRate),
  });
  const invoice = async (body, { issue = true } = {}) => {
    const inv = await api('POST', '/invoices', {
      currency: 'ARS', stockBehavior: 'DISCOUNT', warehouseId: warehouse.id, ...body,
    });
    if (issue) await api('PATCH', `/invoices/${inv.id}/status`, { status: 'ISSUED' });
    return inv;
  };

  // Ventas de mostrador a Consumidor Final, cobradas en el momento.
  const v1 = await invoice({ type: 'FACTURA_B', saleCondition: 'CONTADO', items: [line('LAC-001', 2), line('PAN-001', 1), line('ALM-001', 1)] });
  await api('POST', `/invoices/${v1.id}/pay`, { amount: Number(v1.total), paymentMethod: 'CASH', cashRegisterId: caja.id });
  const v2 = await invoice({ type: 'FACTURA_B', saleCondition: 'CONTADO', items: [line('BEB-001', 2), line('ALM-008', 3), line('FIA-001', 0.35)] });
  await api('POST', `/invoices/${v2.id}/pay`, { amount: Number(v2.total), paymentMethod: 'MERCADO_PAGO' });

  // Venta a cuenta corriente con un cobro parcial: deja saldo para el artículo de cobro.
  const cc1 = await invoice({
    type: 'FACTURA_A', customerId: almacen.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: 'Cuenta Corriente',
    items: [line('ALM-001', 12), line('ALM-005', 10), line('ALM-004', 6), line('LIM-002', 12)],
  });
  await api('POST', `/invoices/${cc1.id}/pay`, { amount: 30000, paymentMethod: 'BANK_TRANSFER', reference: 'Transf. 004512' });

  // Venta a 30 días, sin cobrar.
  const due = new Date(); due.setDate(due.getDate() + 30);
  const cc2 = await invoice({
    type: 'FACTURA_A', customerId: bar.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: '30 días',
    dueDate: due.toISOString().slice(0, 10),
    items: [line('BEB-001', 24), line('BEB-002', 24), line('SRV-001', 1)],
  });

  // Borrador: se usa para la captura del formulario de factura.
  const draft = await invoice({
    type: 'FACTURA_A', customerId: almacen.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: 'Cuenta Corriente',
    items: [line('ALM-002', 10), line('ALM-003', 20), line('LAC-001', 12)],
  }, { issue: false });

  console.log('Ventas cargadas.');
}


// ── Etapa 2: proveedores, compras, pagos y caja ────────────────────────────
async function seedCompras() {
  const [warehouse] = list(await api('GET', '/warehouses'));
  const [caja] = list(await api('GET', '/cash-registers'));
  const prod = {};
  for (const p of list(await api('GET', '/products?limit=100'))) prod[p.sku] = p;

  const banco = await api('POST', '/banks', { name: 'Cuenta corriente pesos', bank: 'Banco de la Nación Argentina', accountNumber: '0110-4520-12345678', currency: 'ARS' });
  await api('POST', `/banks/${banco.id}/movements`, { type: 'CREDIT', amount: 2500000, description: 'Saldo inicial', date: isoDays(-30) });

  const distribuidora = await api('POST', '/suppliers', {
    name: 'Distribuidora del Centro SA', cuit: cuit('30', 70555123), taxCondition: 'RESPONSABLE_INSCRIPTO',
    address: 'Ruta 9 km 694', city: 'Córdoba', phone: '351 498-7700',
  });
  const lacteos = await api('POST', '/suppliers', {
    name: 'Lácteos San José SRL', cuit: cuit('30', 71888456), taxCondition: 'RESPONSABLE_INSCRIPTO',
    city: 'Villa María',
  });

  // La mercadería entra con el remito de compra (la factura nunca mueve stock).
  const recepcion = [['ALM-001', 24, 2600], ['ALM-004', 24, 2100], ['ALM-007', 12, 3100]];
  const remito = await api('POST', '/purchase-remitos', {
    supplierId: distribuidora.id, warehouseId: warehouse.id,
    items: recepcion.map(([sku, quantity, unitPrice]) => ({ productId: prod[sku].id, description: prod[sku].name, quantity, unitPrice })),
  });

  // Factura de la distribuidora, con productos y vinculada al remito: queda impaga.
  const neto = recepcion.reduce((a, [, q, c]) => a + q * c, 0);
  await api('POST', '/purchase-invoices', {
    supplierId: distribuidora.id, type: 'FACTURA_A', number: '0003-00004521', saleCondition: 'CUENTA_CORRIENTE',
    subtotal: neto, taxRate: 21, taxAmount: round2(neto * 0.21), amount: round2(neto * 1.21),
    dueDate: isoDays(30), remitoIds: [remito.id],
    items: recepcion.map(([sku, quantity, unitPrice]) => ({ productId: prod[sku].id, description: prod[sku].name, quantity, unitPrice, taxRate: 21 })),
  });

  // Factura de lácteos cargada solo con totales, pagada con una orden de pago.
  const lacNeto = 180000;
  const lacFactura = await api('POST', '/purchase-invoices', {
    supplierId: lacteos.id, type: 'FACTURA_A', number: '0001-00018830', saleCondition: 'CUENTA_CORRIENTE',
    subtotal: lacNeto, taxRate: 21, taxAmount: round2(lacNeto * 0.21), amount: round2(lacNeto * 1.21), dueDate: isoDays(15),
  });
  const op = await api('POST', '/orden-pagos', {
    supplierId: lacteos.id, currency: 'ARS',
    items: [{ purchaseInvoiceId: lacFactura.id, amount: Number(lacFactura.amount) }],
    payments: [{ method: 'BANK_TRANSFER', amount: Number(lacFactura.amount), bankAccountId: banco.id, reference: 'Transf. 778120' }],
  });
  await api('POST', `/orden-pagos/${op.id}/pay`, {});

  // Movimientos manuales de caja: fondo de cambio a la mañana y un retiro.
  await api('POST', `/cash-registers/${caja.id}/cash-movements`, { type: 'IN', concept: 'FONDO_CAMBIO', amount: 20000, personName: 'Laura Méndez' });
  await api('POST', `/cash-registers/${caja.id}/cash-movements`, { type: 'OUT', concept: 'RETIRO', amount: 15000, personName: 'Laura Méndez' });

  // Pago a cuenta del bar: queda como saldo a favor.
  const [bar] = list(await api('GET', `/customers?search=${encodeURIComponent('BAR EL FARO')}`));
  if (bar) await api('POST', `/current-accounts/customer/${bar.id}/payment`, {
    amount: 50000, paymentMethod: 'CASH', cashRegisterId: caja.id, description: 'Adelanto',
  }).catch((e) => console.warn('  (pago a cuenta omitido)', e.message));

  console.log('Compras, pagos y caja cargados.');
}

// ── Etapa 3: notas de crédito, remitos, presupuestos y órdenes de pedido ───
async function seedDocumentos() {
  const [warehouse] = list(await api('GET', '/warehouses'));
  const banks = list(await api('GET', '/banks'));
  const prod = {};
  for (const p of list(await api('GET', '/products?limit=100'))) prod[p.sku] = p;
  const customer = async (name) => list(await api('GET', `/customers?search=${encodeURIComponent(name)}`))[0];
  const almacen = await customer('DON PEPE');
  const bar = await customer('BAR EL FARO');
  const maria = await customer('MARÍA GÓMEZ') || await customer('MARIA GOMEZ');
  const [caja] = list(await api('GET', '/cash-registers'));

  const line = (sku, quantity) => ({
    productId: prod[sku].id, quantity, unitPrice: Number(prod[sku].price), discountPct: 0, taxRate: Number(prod[sku].taxRate),
  });
  // Ítems de presupuesto y orden de pedido: llevan descripción e importes calculados.
  const docLine = (sku, quantity) => {
    const unitPrice = Number(prod[sku].price);
    const taxRate = Number(prod[sku].taxRate);
    const subtotal = round2(unitPrice * quantity);
    const taxAmount = round2(subtotal * taxRate / 100);
    return { productId: prod[sku].id, description: prod[sku].name, quantity, unitPrice, discountPct: 0, taxRate, subtotal, taxAmount, total: round2(subtotal + taxAmount) };
  };
  const invoice = async (body) => {
    const inv = await api('POST', '/invoices', { currency: 'ARS', stockBehavior: 'DISCOUNT', warehouseId: warehouse.id, ...body });
    await api('PATCH', `/invoices/${inv.id}/status`, { status: 'ISSUED' });
    return inv;
  };

  // Nota de crédito sobre una venta ya cobrada: 2 yogures vencidos. Queda con
  // saldo para devolver (la captura muestra «Registrar devolución»).
  const ventaMaria = await invoice({
    type: 'FACTURA_B', customerId: maria.id, saleCondition: 'CONTADO', paymentTerms: 'Contado',
    items: [line('LAC-002', 4), line('ALM-007', 1), line('LIM-001', 2)],
  });
  await api('POST', `/invoices/${ventaMaria.id}/pay`, { amount: Number(ventaMaria.total), paymentMethod: 'CASH', cashRegisterId: caja.id });
  await invoice({
    type: 'NOTA_CREDITO_B', customerId: maria.id, saleCondition: 'CONTADO', paymentTerms: 'Contado',
    originInvoiceId: ventaMaria.id, notes: `NC por Factura B ${ventaMaria.number}: yogur vencido`,
    items: [line('LAC-002', 2)],
  });

  // NC sobre la venta a 30 días del bar (todavía impaga): se aplica sola a la factura.
  const facturaBar = list(await api('GET', `/invoices?customerId=${bar.id}&limit=10`)).find((i) => i.type === 'FACTURA_A');
  if (facturaBar) {
    await invoice({
      type: 'NOTA_CREDITO_A', customerId: bar.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: '30 días',
      originInvoiceId: facturaBar.id, notes: `NC por Factura A ${facturaBar.number}: 4 gaseosas con envase dañado`,
      items: [line('BEB-001', 4)],
    });
  }

  // Remitos libres al bar (reparto semanal), para facturarlos juntos después.
  for (const items of [[['BEB-001', 12], ['BEB-002', 12]], [['BEB-002', 18], ['ALM-008', 6]]]) {
    await api('POST', '/remitos', {
      customerId: bar.id, warehouseId: warehouse.id, transport: 'Reparto propio',
      items: items.map(([sku, quantity]) => ({ productId: prod[sku].id, quantity })),
    });
  }

  // Venta con stock reservado: el almacén retira la mercadería en dos veces.
  const reserva = await invoice({
    type: 'FACTURA_A', customerId: almacen.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: 'Cuenta Corriente',
    stockBehavior: 'RESERVE', items: [line('ALM-002', 20), line('ALM-003', 30), line('ALM-006', 15)],
  });
  await api('POST', '/remitos', {
    customerId: almacen.id, invoiceId: reserva.id, notes: 'Retira el lunes con camioneta propia',
    items: [['ALM-002', 20], ['ALM-003', 30], ['ALM-006', 15]].map(([sku, quantity]) => ({ productId: prod[sku].id, quantity })),
  });

  // Presupuestos: uno enviado, uno en borrador y uno aceptado que pasa a orden de pedido.
  const validUntil = isoDays(15);
  const enviado = await api('POST', '/budgets', {
    type: 'FACTURA_A', customerId: bar.id, validUntil, paymentTerms: '30 días', notes: 'Bebidas para el evento de fin de año',
    items: [docLine('BEB-001', 48), docLine('BEB-002', 48), docLine('FIA-001', 3)],
  });
  await api('PATCH', `/budgets/${enviado.id}/status`, { status: 'SENT' });
  await api('POST', '/budgets', {
    type: 'FACTURA_A', customerId: almacen.id, validUntil, paymentTerms: 'Cuenta Corriente', notes: 'Reposición mensual de almacén',
    items: [docLine('ALM-001', 24), docLine('ALM-005', 20), docLine('ALM-004', 12), docLine('LIM-001', 12)],
  });
  const aceptado = await api('POST', '/budgets', {
    type: 'FACTURA_A', customerId: bar.id, validUntil, paymentTerms: 'Contado', notes: 'Pedido de limpieza para el local',
    items: [docLine('LIM-001', 10), docLine('LIM-002', 12), docLine('PER-001', 6)],
  });
  await api('PATCH', `/budgets/${aceptado.id}/status`, { status: 'SENT' });
  await api('PATCH', `/budgets/${aceptado.id}/status`, { status: 'ACCEPTED' });

  const op = await api('POST', '/orden-pedidos', {
    customerId: bar.id, budgetId: aceptado.id, currency: 'ARS', saleCondition: 'CONTADO', paymentTerms: 'Contado',
    stockBehavior: 'DISCOUNT', warehouseId: warehouse.id, notes: 'Pedido de limpieza para el local',
    items: [docLine('LIM-001', 10), docLine('LIM-002', 12), docLine('PER-001', 6)],
  });
  await api('PATCH', `/orden-pedidos/${op.id}/status`, { status: 'CONFIRMED' });
  if (banks[0]) {
    await api('POST', `/orden-pedidos/${op.id}/pay`, {
      amount: 20000, paymentMethod: 'BANK_TRANSFER', bankAccountId: banks[0].id, reference: 'Transf. 120934',
    });
  }

  console.log('Notas de crédito, remitos, presupuestos y órdenes de pedido cargados.');
}

// ── Etapa 4: equipo, puntos de venta y segundo almacén ──────────────────────
// Usuarios de ejemplo para la pantalla de Usuarios: el alta es solo de
// SUPER_ADMIN, así que van directo a la base. Su contraseña es aleatoria: no
// sirven para iniciar sesión, solo para que la lista no tenga un único usuario.
const TEAM = [
  ['martin_caja',     'Martín Sosa',   'SELLER'],
  ['rocio_finanzas',  'Rocío Paz',     'FINANCES'],
  ['diego_deposito',  'Diego Herrera', 'WAREHOUSE_CLERK'],
];

async function seedEquipo() {
  const prisma = new PrismaClient();
  const ids = {};
  try {
    const [{ companyId }] = await prisma.$queryRaw`SELECT "companyId" FROM users WHERE username = ${DEMO.username}`;
    for (const [username, name, role] of TEAM) {
      const found = await prisma.$queryRaw`SELECT id FROM users WHERE username = ${username}`;
      if (found.length) { ids[username] = found[0].id; continue; }
      const id = require('crypto').randomUUID();
      const hash = await bcrypt.hash(require('crypto').randomBytes(24).toString('hex'), 10);
      await prisma.$executeRaw`
        INSERT INTO users (id, username, password, name, role, "companyId", "updatedAt")
        VALUES (${id}, ${username}, ${hash}, ${name}, ${role}::"UserRole", ${companyId}, NOW())`;
      ids[username] = id;
    }
    const [laura] = await prisma.$queryRaw`SELECT id FROM users WHERE username = ${DEMO.username}`;
    ids[DEMO.username] = laura.id;
  } finally {
    await prisma.$disconnect();
  }

  // Puntos de venta: el mostrador con las dos personas que facturan.
  const mostrador = await api('POST', '/pdv', { number: 1, name: 'Mostrador' });
  await api('POST', '/pdv', { number: 2, name: 'Pedidos y reparto' });
  for (const u of [DEMO.username, 'martin_caja']) {
    await api('POST', `/pdv/${mostrador.id}/assign`, { userId: ids[u] });
  }

  // Segundo almacén: el depósito del fondo, con mercadería de reposición.
  const [salon] = list(await api('GET', '/warehouses'));
  const deposito = await api('POST', '/warehouses', { name: 'Depósito', address: 'Av. San Martín 1450 (fondo)' });
  const bySku = async (sku) => list(await api('GET', `/products?search=${sku}&limit=1`))[0];
  for (const [sku, qty] of [['BEB-001', 60], ['BEB-002', 96], ['ALM-001', 40], ['LIM-002', 48]]) {
    const p = await bySku(sku);
    await api('POST', '/stock/movement', {
      productId: p.id, warehouseId: deposito.id, type: 'ADJUSTMENT_IN', quantity: qty, reason: 'Stock inicial',
    });
  }
  // Reposición de góndola: del depósito al salón.
  const gaseosa = await bySku('BEB-001');
  await api('POST', '/stock/transfer', {
    productId: gaseosa.id, fromWarehouseId: deposito.id, toWarehouseId: salon.id, quantity: 24, reason: 'Reposición de góndola',
  });

  console.log('Usuarios, puntos de venta y depósito cargados.');
}

// ── Etapa 5: cheques de cobranzas ───────────────────────────────────────────
// Ventas a cuenta corriente cobradas con cheque: dos quedan en cartera (una
// vencida), una se deposita y se acredita y otra se deposita y se rechaza.
async function seedCheques() {
  // Ventas mayoristas que salen del depósito (el salón tiene stock reservado).
  const warehouse = list(await api('GET', '/warehouses')).find((w) => w.name === 'Depósito');
  const [banco] = list(await api('GET', '/banks'));
  const prod = {};
  for (const p of list(await api('GET', '/products?limit=100'))) prod[p.sku] = p;
  const customer = async (name) => list(await api('GET', `/customers?search=${encodeURIComponent(name)}`))[0];
  const almacen = await customer('DON PEPE');
  const bar = await customer('BAR EL FARO');
  const line = (sku, quantity) => ({
    productId: prod[sku].id, quantity, unitPrice: Number(prod[sku].price), discountPct: 0, taxRate: Number(prod[sku].taxRate),
  });

  const cobrarConCheque = async (cliente, items, cheque) => {
    const inv = await api('POST', '/invoices', {
      type: 'FACTURA_A', customerId: cliente.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: 'Cuenta corriente',
      currency: 'ARS', stockBehavior: 'DISCOUNT', warehouseId: warehouse.id, items: items.map(([sku, q]) => line(sku, q)),
    });
    await api('PATCH', `/invoices/${inv.id}/status`, { status: 'ISSUED' });
    // La respuesta trae el recibo fuera de `data`: se pide con fetch directo.
    const res = await fetch(`${API}/invoices/${inv.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: Number(inv.total), paymentMethod: 'CHECK', ...cheque }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(`Cobro con cheque → ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
    return json.recibo;
  };

  await cobrarConCheque(almacen, [['ALM-001', 12], ['BEB-002', 24]],
    { bank: 'Banco Galicia', reference: '0007-0285-00045871', checkDueDate: isoDays(25) });
  await cobrarConCheque(bar, [['BEB-001', 12], ['BEB-002', 24]],
    { bank: 'Banco Nación', reference: '0011-0320-00918244', checkDueDate: isoDays(-3) });
  const acreditado = await cobrarConCheque(bar, [['LIM-002', 12], ['BEB-002', 12]],
    { bank: 'Banco Nación', reference: '0011-0320-00918190', checkDueDate: isoDays(-12) });
  const rechazado = await cobrarConCheque(almacen, [['ALM-001', 12], ['LIM-002', 12], ['BEB-002', 12]],
    { bank: 'Banco de Córdoba', reference: '0020-0901-00310077', checkDueDate: isoDays(-6) });

  if (banco) {
    await api('POST', `/banks/${banco.id}/deposit-check/${acreditado.id}`);
    await api('PATCH', `/recibos/${acreditado.id}/check-status`, { checkStatus: 'CLEARED' });
    await api('POST', `/banks/${banco.id}/deposit-check/${rechazado.id}`);
    await api('PATCH', `/recibos/${rechazado.id}/check-status`, { checkStatus: 'BOUNCED', bounceMode: 'INTERNAL_NOTE' });
  }
  console.log('Cheques de cobranzas cargados.');
}

// ── Etapa 6: deuda vencida, compra sin recibir y recepción pendiente ────────
// Datos para los artículos de clientes, recepción de mercadería y reportes.
async function seedRecepcionYReportes() {
  const warehouses = list(await api('GET', '/warehouses'));
  const deposito = warehouses.find((w) => w.name === 'Depósito');
  const prod = {};
  for (const p of list(await api('GET', '/products?limit=100'))) prod[p.sku] = p;
  const line = (sku, quantity) => ({
    productId: prod[sku].id, quantity, unitPrice: Number(prod[sku].price), discountPct: 0, taxRate: Number(prod[sku].taxRate),
  });

  // Un kiosco que compra a cuenta y paga tarde: deuda en varios tramos de antigüedad.
  const kiosco = await api('POST', '/customers', {
    name: 'Kiosco La Parada', taxId: cuit('20', 29444555), taxCondition: 'MONOTRIBUTISTA', saleCondition: 'CUENTA_CORRIENTE',
    address: 'Av. Colón 2150', city: 'Córdoba', phone: '351 612-3344',
  });
  for (const [dias, items] of [[-100, [['BEB-002', 6], ['LIM-002', 4]]], [-45, [['BEB-002', 6], ['ALM-001', 4]]], [-10, [['LIM-002', 6], ['BEB-001', 6]]]]) {
    const inv = await api('POST', '/invoices', {
      type: 'FACTURA_A', customerId: kiosco.id, saleCondition: 'CUENTA_CORRIENTE', paymentTerms: 'Cuenta corriente',
      currency: 'ARS', stockBehavior: 'DISCOUNT', warehouseId: deposito.id, dueDate: isoDays(dias),
      items: items.map(([sku, q]) => line(sku, q)),
    });
    await api('PATCH', `/invoices/${inv.id}/status`, { status: 'ISSUED' });
  }

  // Factura de lácteos con productos, todavía sin mercadería recibida.
  const [lacteos] = list(await api('GET', `/suppliers?search=${encodeURIComponent('LÁCTEOS')}`));
  const pedido = [['LAC-001', 48, 950], ['LAC-002', 24, 1400]].filter(([sku]) => prod[sku]);
  const neto = pedido.reduce((a, [, q, c]) => a + q * c, 0);
  await api('POST', '/purchase-invoices', {
    supplierId: lacteos.id, type: 'FACTURA_A', number: '0001-00019102', saleCondition: 'CUENTA_CORRIENTE',
    subtotal: neto, taxRate: 21, taxAmount: round2(neto * 0.21), amount: round2(neto * 1.21), dueDate: isoDays(20),
    items: pedido.map(([sku, quantity, unitPrice]) => ({ productId: prod[sku].id, description: prod[sku].name, quantity, unitPrice, taxRate: 21 })),
  });

  // Recepción cargada por el depósito: queda pendiente de confirmación.
  // Se inicia sesión como Diego con una contraseña temporal y después se
  // vuelve a una aleatoria (el usuario de ejemplo no sirve para entrar).
  const [distribuidora] = list(await api('GET', `/suppliers?search=${encodeURIComponent('DISTRIBUIDORA')}`));
  const prisma = new PrismaClient();
  const crypto = require('crypto');
  const temp = crypto.randomBytes(16).toString('hex');
  try {
    await prisma.$executeRaw`UPDATE users SET password = ${await bcrypt.hash(temp, 10)} WHERE username = 'diego_deposito'`;
    const { token: diego } = await api('POST', '/auth/login', { username: 'diego_deposito', password: temp });
    const res = await fetch(`${API}/purchase-remitos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${diego}` },
      body: JSON.stringify({
        supplierId: distribuidora.id, warehouseId: deposito.id, notes: 'Remito 0002-00007788 · Transporte Sur',
        items: [['ALM-001', 30], ['ALM-004', 24], ['ALM-007', 12]].map(([sku, quantity]) => ({ productId: prod[sku].id, description: prod[sku].name, quantity })),
      }),
    });
    if (!res.ok) throw new Error(`Recepción del depósito → ${res.status} ${(await res.text()).slice(0, 300)}`);
  } finally {
    await prisma.$executeRaw`UPDATE users SET password = ${await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10)} WHERE username = 'diego_deposito'`;
    await prisma.$disconnect();
  }
  console.log('Deuda vencida, compra sin recibir y recepción pendiente cargadas.');
}

// ── Etapa 7: lotes, tarjetas, abono y retención ─────────────────────────────
async function seedFinanzasYLotes() {
  const warehouses = list(await api('GET', '/warehouses'));
  const salon = warehouses.find((w) => w.name !== 'Depósito');
  const prod = {};
  for (const p of list(await api('GET', '/products?limit=100'))) prod[p.sku] = p;
  const supplier = async (q) => list(await api('GET', `/suppliers?search=${encodeURIComponent(q)}`))[0];
  const customer = async (q) => list(await api('GET', `/customers?search=${encodeURIComponent(q)}`))[0];

  // Lotes: el queso y el yogur se controlan por lote y vencimiento.
  for (const sku of ['FIA-001', 'LAC-002']) await api('PUT', `/products/${prod[sku].id}`, { trackLots: true });
  const lacteos = await supplier('LÁCTEOS');
  await api('POST', '/purchase-remitos', {
    supplierId: lacteos.id, warehouseId: salon.id, notes: 'Remito 0001-00020455',
    items: [
      ['FIA-001', 8, 'Q-2611', isoDays(18)], ['FIA-001', 10, 'Q-2612', isoDays(75)],
      ['LAC-002', 12, 'Y-0412', isoDays(-3)], ['LAC-002', 24, 'Y-0419', isoDays(25)],
    ].map(([sku, quantity, lotNumber, expiresAt]) => ({ productId: prod[sku].id, description: prod[sku].name, quantity, lotNumber, expiresAt })),
  });

  // Tarjetas con recargo por cuotas.
  await api('POST', '/cards', {
    name: 'Visa', type: 'CREDIT', bank: 'Banco Galicia',
    surcharges: [[1, 0], [3, 8], [6, 15], [12, 30]].map(([installments, surchargePercent]) => ({ installments, surchargePercent })),
  });
  await api('POST', '/cards', { name: 'Maestro', type: 'DEBIT', surcharges: [{ installments: 1, surchargePercent: 0 }] });

  // Abono: reparto a domicilio mensual del almacén.
  const almacen = await customer('DON PEPE');
  const proximoMes = new Date(); proximoMes.setMonth(proximoMes.getMonth() + 1, 1);
  await api('POST', '/recurring-invoices', {
    name: 'Reparto a domicilio mensual', customerId: almacen.id, type: 'FACTURA_A', saleCondition: 'CUENTA_CORRIENTE',
    paymentTerms: 'Cuenta corriente', frequency: 'MONTHLY', dayOfMonth: 1, useCurrentPrices: true,
    startDate: proximoMes.toISOString().slice(0, 10),
    items: [{ productId: prod['SRV-001'].id, quantity: 4, unitPrice: Number(prod['SRV-001'].price), taxRate: Number(prod['SRV-001'].taxRate) }],
  });

  // Retención de Ganancias a la distribuidora, practicada al pagarle.
  const distribuidora = await supplier('DISTRIBUIDORA');
  await api('POST', `/suppliers/${distribuidora.id}/retentions`, {
    type: 'GANANCIAS', base: 'NETO', percentage: 2, arcaImpuesto: '217', arcaRegimen: '078', notes: 'RG 830 · bienes de cambio',
  });
  const [retencion] = list(await api('GET', `/suppliers/${distribuidora.id}/retentions`));
  const factura = list(await api('GET', '/purchase-invoices?limit=50')).find((i) => i.supplierId === distribuidora.id && i.status !== 'PAID');
  const [banco] = list(await api('GET', '/banks'));
  if (factura && banco) {
    const total = Number(factura.amount);
    const neto = Number(factura.subtotal);
    const retenido = round2(neto * 0.02);
    const op = await api('POST', '/orden-pagos', {
      supplierId: distribuidora.id, currency: 'ARS',
      items: [{ purchaseInvoiceId: factura.id, amount: total }],
      retenciones: [{ supplierRetentionId: retencion.id, type: 'GANANCIAS', base: 'NETO', baseAmount: neto, percentage: 2, amount: retenido, arcaImpuesto: '217', arcaRegimen: '078' }],
      payments: [{ method: 'BANK_TRANSFER', amount: round2(total - retenido), bankAccountId: banco.id, reference: 'Transf. 781455' }],
    });
    await api('POST', `/orden-pagos/${op.id}/pay`, {});
  }
  console.log('Lotes, tarjetas, abono y retención cargados.');
}

// ── Etapa 8: motivos de caja, notas internas y NC de proveedor ─────────────
async function seedNotasYMotivos() {
  const motivos = {};
  for (const [name, type] of [['Combustible', 'OUT'], ['Viáticos', 'OUT'], ['Aporte del dueño', 'IN'], ['Diferencia de caja', 'BOTH']]) {
    motivos[name] = await api('POST', '/cash-movement-reasons', { name, type });
  }
  const [caja] = list(await api('GET', '/cash-registers'));
  if (caja) {
    await api('POST', `/cash-registers/${caja.id}/cash-movements`, {
      type: 'OUT', concept: 'RETIRO', amount: 12000, personName: 'Martín Gómez', reasonId: motivos.Combustible.id,
    });
  }

  // Notas internas: interés por mora al kiosco y bonificación de la distribuidora.
  const [kiosco] = list(await api('GET', `/customers?search=${encodeURIComponent('LA PARADA')}`));
  if (kiosco) await api('POST', '/internal-notes', {
    type: 'DEBIT', customerId: kiosco.id, currency: 'ARS', amount: 4500, reason: 'Interés por mora', notes: 'Facturas vencidas hace más de 90 días',
  });
  const [distribuidora] = list(await api('GET', `/suppliers?search=${encodeURIComponent('DISTRIBUIDORA')}`));
  if (distribuidora) await api('POST', '/internal-notes', {
    type: 'CREDIT', supplierId: distribuidora.id, currency: 'ARS', amount: 7500, reason: 'Bonificación por volumen',
  });

  // NC de Lácteos por 6 yogures vencidos, vinculada a su factura.
  const [lacteos] = list(await api('GET', `/suppliers?search=${encodeURIComponent('LÁCTEOS')}`));
  const facturas = lacteos ? list(await api('GET', `/purchase-invoices?supplierId=${lacteos.id}&limit=50`)) : [];
  const origen = facturas.find((f) => f.number === '0001-00019102');
  if (origen) {
    const neto = 6 * 1400;
    await api('POST', '/purchase-invoices', {
      supplierId: lacteos.id, type: 'NOTA_CREDITO_A', number: '0001-00000412', saleCondition: 'CUENTA_CORRIENTE',
      subtotal: neto, taxRate: 21, taxAmount: round2(neto * 0.21), amount: round2(neto * 1.21),
      originInvoiceId: origen.id, notes: 'Yogur vencido (6 u.)',
    });
  }
  console.log('Motivos de caja, notas internas y NC de proveedor cargados.');
}

const round2 = (n) => Math.round(n * 100) / 100;
const isoDays = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); };
const list = (d) => (Array.isArray(d) ? d : (d && (d.data || d.items)) || []);

async function main() {
  await ensureCompany();
  token = (await api('POST', '/auth/login', { username: DEMO.username, password: DEMO.password })).token;
  const has = async (p) => list(await api('GET', p)).length > 0;
  if (!(await has('/products?search=ALM-001&limit=1'))) await seedVentas();
  else console.log('Etapa 1 (ventas) ya cargada.');
  if (!(await has('/suppliers?limit=1'))) await seedCompras();
  else console.log('Etapa 2 (compras) ya cargada.');
  if (!(await has('/budgets?limit=1'))) await seedDocumentos();
  else console.log('Etapa 3 (NC, remitos, presupuestos y pedidos) ya cargada.');
  if (!(await has('/pdv'))) await seedEquipo();
  else console.log('Etapa 4 (usuarios, puntos de venta y depósito) ya cargada.');
  if (!(await has('/recibos/checks/list?limit=1'))) await seedCheques();
  else console.log('Etapa 5 (cheques) ya cargada.');
  if (!(await has(`/customers?search=${encodeURIComponent('LA PARADA')}`))) await seedRecepcionYReportes();
  else console.log('Etapa 6 (deuda vencida y recepción pendiente) ya cargada.');
  if (!(await has('/cards'))) await seedFinanzasYLotes();
  else console.log('Etapa 7 (lotes, tarjetas, abono y retención) ya cargada.');
  if (!(await has('/cash-movement-reasons'))) await seedNotasYMotivos();
  else console.log('Etapa 8 (motivos de caja, notas internas y NC de proveedor) ya cargada.');

  // Bases cargadas con una versión anterior del seed: la cuenta bancaria sin saldo inicial.
  for (const b of list(await api('GET', '/banks'))) {
    const movs = list(await api('GET', `/banks/${b.id}/movements?limit=200`));
    if (!movs.some((m) => m.description === 'Saldo inicial')) {
      await api('POST', `/banks/${b.id}/movements`, { type: 'CREDIT', amount: 2500000, description: 'Saldo inicial', date: isoDays(-30) });
      console.log('Saldo inicial agregado a la cuenta bancaria.');
    }
  }
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
