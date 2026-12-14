// Saca las capturas del manual navegando la app real con la empresa de ejemplo.
//
// Requisitos: backend (:3000) y frontend (:5173) corriendo, y la empresa
// cargada con `node manual/scripts/seed-demo.cjs`.
// Uso: node manual/scripts/capturas.cjs [filtro]
//   filtro opcional: solo las capturas cuyo nombre lo contenga.
//
// Las imágenes van a manual/public/capturas/<área>/<nombre>.png. Volver a correr
// el script las reemplaza: así se actualizan cuando cambia la interfaz.
const path = require('path');
const fs = require('fs');
const { createRequire } = require('module');

const req = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'));
const puppeteer = req('puppeteer');
const { DEMO } = require('./demo-config.cjs');

const WEB = process.env.UI_BASE || 'http://localhost:5173';
const API = process.env.API_BASE || 'http://localhost:3000/api';
const OUT = path.resolve(__dirname, '..', 'public', 'capturas');
const filter = process.argv[2] || '';
// Sesión guardada entre corridas (fuera del repo: ver .gitignore).
const SESSION = path.join(__dirname, '.session.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let token;
async function api(p) {
  const res = await fetch(API + p, { headers: { Authorization: `Bearer ${token}` } });
  const json = await res.json();
  return json.data !== undefined ? json.data : json;
}
const list = (d) => (Array.isArray(d) ? d : d.data || d.items || []);

/** Hace clic en el primer botón cuyo texto visible coincida. */
/** Como clickText, pero el texto del botón solo tiene que empezar así (botones con contador o ayuda). */
async function clickStarts(page, text, selector = 'button') {
  const ok = await page.evaluate((text, selector) => {
    const el = [...document.querySelectorAll(selector)].find((b) => b.innerText.trim().startsWith(text) && b.offsetParent);
    if (el) el.click();
    return !!el;
  }, text, selector);
  if (!ok) throw new Error(`No encontré «${text}…»`);
}

async function clickText(page, text, selector = 'button') {
  const ok = await page.evaluate((text, selector) => {
    const el = [...document.querySelectorAll(selector)].find((b) => b.innerText.trim() === text && b.offsetParent);
    if (el) el.click();
    return !!el;
  }, text, selector);
  if (!ok) throw new Error(`No encontré «${text}»`);
  await sleep(700);
}

/** Elige una opción de un Select de Headless UI identificado por su etiqueta. */
async function pickListbox(page, label, optionText) {
  const ok = await page.evaluate((label) => {
    const lab = [...document.querySelectorAll('label')].find((l) => l.innerText.trim() === label);
    const btn = lab && lab.parentElement.querySelector('button');
    if (btn) btn.click();
    return !!btn;
  }, label);
  if (!ok) throw new Error(`No encontré el select «${label}»`);
  await sleep(400);
  await clickText(page, optionText, '[role="option"]');
}

/** Abre el menú «Acción» de la fila del Banco de Cheques con ese número de cheque. */
async function openChequeMenuIn(page, numero) {
  const ok = await page.evaluate((numero) => {
    const row = [...document.querySelectorAll('tbody tr')].find((tr) => tr.innerText.includes(numero));
    const btn = row && [...row.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith('Acción'));
    if (btn) btn.click();
    return !!btn;
  }, numero);
  if (!ok) throw new Error(`No encontré el cheque ${numero}`);
  await sleep(500);
}

/** Escribe en un input reemplazando lo que tenía. */
async function typeInto(page, selector, text) {
  await page.click(selector, { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type(selector, text);
}

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1440, height: 900 } });
  const page = await browser.newPage();

  // Sesión: se reusa la de la corrida anterior (el login tiene rate-limit de
  // 10 intentos cada 15 minutos) y solo se inicia sesión si venció.
  await page.goto(WEB + '/login', { waitUntil: 'networkidle2' });
  const readToken = () => page.evaluate(() => JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || null);
  if (fs.existsSync(SESSION)) {
    const saved = JSON.parse(fs.readFileSync(SESSION, 'utf8'));
    await page.evaluate((saved) => { for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v); }, saved);
    token = await readToken();
    const ok = token && (await fetch(API + '/companies/current', { headers: { Authorization: `Bearer ${token}` } })).ok;
    if (!ok) { token = null; await page.evaluate(() => localStorage.clear()); }
  }
  if (!token) {
    await page.goto(WEB + '/login', { waitUntil: 'networkidle2' });
    await page.waitForSelector('input[name="username"]');
    await page.type('input[name="username"]', DEMO.username);
    await page.type('input[name="password"]', DEMO.password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
      page.click('button[type="submit"]'),
    ]);
    await sleep(1500);
    if (page.url().includes('/login')) throw new Error('No se pudo iniciar sesión en la app (¿rate-limit? esperá 15 minutos)');
    token = await readToken();
    const dump = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    fs.writeFileSync(SESSION, JSON.stringify(dump));
  }

  // Ids de los datos de ejemplo.
  const invoices = list(await api('/invoices?limit=50'));
  const ccConSaldo = invoices.find((i) => i.status === 'PARTIALLY_PAID');
  const borrador = invoices.find((i) => i.status === 'DRAFT');
  const yerba = list(await api('/products?search=Yerba&limit=5'))[0];
  if (!ccConSaldo || !borrador || !yerba) throw new Error('Faltan datos de ejemplo: corré seed-demo.cjs');
  const suppliers = list(await api('/suppliers?limit=20'));
  const distribuidora = suppliers.find((x) => /DISTRIBUIDORA/.test(x.name));
  const purchaseInvoices = list(await api('/purchase-invoices?limit=20'));
  const facturaDistribuidora = purchaseInvoices.find((i) => i.supplierId === distribuidora?.id);
  const ordenPago = list(await api('/orden-pagos?limit=5'))[0];
  const [caja] = list(await api('/cash-registers'));
  const almacen = list(await api(`/customers?search=${encodeURIComponent('DON PEPE')}`))[0];
  if (!facturaDistribuidora || !ordenPago || !caja || !almacen) throw new Error('Faltan datos de compras: corré seed-demo.cjs');
  // Etapa 3: notas de crédito, remitos, presupuestos y órdenes de pedido.
  const ncMaria = invoices.find((i) => i.type === 'NOTA_CREDITO_B');
  const remitos = list(await api('/remitos?limit=50'));
  const remitoReserva = remitos.find((r) => r.status === 'PENDING');
  const remitoLibre = remitos.find((r) => !r.invoiceId && !r.ordenPedidoId && !r.budgetId && r.status !== 'CANCELLED' && !r.billedInvoice);
  const budgets = list(await api('/budgets?limit=20'));
  const presupuestoEnviado = budgets.find((b) => b.status === 'SENT');
  const presupuestoBorrador = budgets.find((b) => b.status === 'DRAFT');
  const ordenPedido = list(await api('/orden-pedidos?limit=10')).find((o) => o.status === 'PARTIALLY_PAID');
  const etapa3 = ncMaria && remitoReserva && remitoLibre && presupuestoEnviado && presupuestoBorrador && ordenPedido;
  // Etapa 6: deuda vencida, compra sin recibir y recepción pendiente.
  const kiosco = list(await api(`/customers?search=${encodeURIComponent('LA PARADA')}`))[0];
  const bar = list(await api(`/customers?search=${encodeURIComponent('BAR EL FARO')}`))[0];
  const remitosCompra = list(await api('/purchase-remitos?limit=20'));
  const recepcionPendiente = remitosCompra.find((r) => r.status === 'PENDING_CONFIRMATION');
  const facturaSinRecibir = purchaseInvoices.find((i) => i.number === '0001-00019102')
    || list(await api('/purchase-invoices?limit=50')).find((i) => i.number === '0001-00019102');
  const reciboCobro = list(await api('/recibos?limit=50')).find((r) => r.status === 'EMITTED' && r.invoiceId && r.paymentMethod !== 'COMPENSACION');
  const etapa6 = kiosco && bar && recepcionPendiente && facturaSinRecibir && reciboCobro;
  // Etapa 7: lotes, tarjetas, abono y retención.
  const [cuentaBanco] = list(await api('/banks'));
  const etapa7 = cuentaBanco && list(await api('/cards')).length > 0;
  // Etapa 8: motivos de caja, notas internas y NC de proveedor.
  const [ncProveedor] = list(await api('/purchase-invoices?search=0001-00000412'));
  const [facturaMail] = list(await api('/invoices?limit=1'));
  const etapa8 = ncProveedor && list(await api('/cash-movement-reasons')).length > 0;



  const openChequeMenu = (numero) => openChequeMenuIn(page, numero);
  const go = async (route, height = 900) => {
    await page.setViewport({ width: 1440, height });
    await page.goto(WEB + route, { waitUntil: 'networkidle2' });
    await sleep(1200);
  };
  const shot = async (name, opts = {}) => {
    const file = path.join(OUT, name + '.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (opts.modal) {
      // El contenedor del modal ocupa toda la pantalla: se recorta al panel visible
      // (el elemento más grande dentro del diálogo que no cubre todo el viewport).
      const clip = await page.evaluate(() => {
        const dlg = document.querySelector('[role="dialog"]');
        if (!dlg) return null;
        const vw = innerWidth, vh = innerHeight;
        let best = null;
        for (const el of [dlg, ...dlg.querySelectorAll('*')]) {
          const r = el.getBoundingClientRect();
          if (r.width < 200 || r.height < 150 || (r.width >= vw - 1 && r.height >= vh - 1)) continue;
          if (!best || r.width * r.height > best.width * best.height) best = { x: r.x, y: r.y, width: r.width, height: r.height };
        }
        return best;
      });
      if (!clip) throw new Error(`${name}: no encontré el modal`);
      const pad = 12;
      await page.screenshot({ path: file, clip: { x: clip.x - pad, y: clip.y - pad, width: clip.width + pad * 2, height: clip.height + pad * 2 } });
    } else {
      await page.screenshot({ path: file });
    }
    console.log('  ✓', path.relative(OUT, file));
  };

  const shots = {
    'ventas/facturas-lista': async () => { await go('/invoices'); await shot('ventas/facturas-lista'); },
    'ventas/factura-formulario': async () => {
      await go(`/invoices/${borrador.id}/edit`, 1000);
      await clickText(page, 'Clásico');
      await shot('ventas/factura-formulario');
    },
    'ventas/factura-mostrador': async () => {
      await go('/invoices/new');
      await clickText(page, 'Mostrador');
      // Empresa responsable inscripta: a Consumidor Final le corresponde Factura B.
      await page.evaluate(() => {
        const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'FACTURA_B'));
        const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        set.call(sel, 'FACTURA_B');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // Una venta cargada «escaneando»: N*código suma N unidades.
      const scan = 'input[placeholder*="Escaneá o escribí código"]';
      for (const code of ['2*LAC-001', 'PAN-001', 'ALM-001', '3*BEB-002']) {
        await page.click(scan);
        await page.type(scan, code);
        await page.keyboard.press('Enter');
        await sleep(900);
      }
      await shot('ventas/factura-mostrador');
      await clickText(page, 'Clásico'); // deja la preferencia como estaba
    },
    'ventas/factura-detalle': async () => { await go(`/invoices/${ccConSaldo.id}`); await shot('ventas/factura-detalle'); },
    'ventas/cobro-modal': async () => {
      await go(`/invoices/${ccConSaldo.id}`);
      await clickText(page, 'Registrar cobro');
      await sleep(800);
      await shot('ventas/cobro-modal', { modal: true });
    },
    'ventas/recibos-lista': async () => { await go('/recibos'); await shot('ventas/recibos-lista'); },
    'catalogo/productos-lista': async () => { await go('/products'); await shot('catalogo/productos-lista'); },
    'catalogo/producto-formulario': async () => {
      await go(`/products/${yerba.id}/edit`, 1000);
      await shot('catalogo/producto-formulario');
    },
    'catalogo/precios-masivos': async () => {
      await go('/products/bulk-price-update');
      // Seleccionar todo (primer botón del encabezado de la tabla) y subir un 8 %.
      // textContent y no innerText: el encabezado se ve en mayúsculas por CSS.
      await page.waitForFunction(() => document.body.textContent.includes('Precio actual'));
      await page.evaluate(() => {
        const head = [...document.querySelectorAll('div')].find((d) => d.children.length < 15 && [...d.children].some((c) => c.textContent?.trim() === 'Precio actual'));
        head.querySelector('button').click();
      });
      await sleep(400);
      await typeInto(page, 'input[placeholder="% de ajuste"]', '8');
      await clickText(page, 'Aumentar');
      await shot('catalogo/precios-masivos');
    },
    'stock/inventario': async () => { await go('/stock'); await shot('stock/inventario'); },
    'stock/ajuste-modal': async () => {
      await go('/stock');
      await page.type('input[placeholder="SKU, nombre, código de barras, marca..."]', 'Aceite');
      await sleep(1500);
      await page.click('button[title="Ajustar stock"]');
      await sleep(600);
      await clickText(page, 'Salida');
      await page.type('[role="dialog"] input[type="number"]', '2');
      await page.type('input[placeholder="Ej: corrección de inventario"]', 'Rotura: 2 botellas caídas en góndola');
      await sleep(300);
      await shot('stock/ajuste-modal', { modal: true });
    },
    'stock/conteo-fisico': async () => {
      await go('/stock/physical-count', 1000);
      await pickListbox(page, 'Almacén *', 'Salón de ventas');
      await sleep(1500);
      await typeInto(page, 'input[placeholder="Ej: Conteo mensual de inventario"]', 'Conteo mensual de diciembre');
      // Dos diferencias visibles: faltan 3 kg de banana y sobra 1 paquete de café.
      await page.evaluate(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const row = (name) => [...document.querySelectorAll('div.grid')].find((d) => d.innerText.includes(name) && d.querySelector('input[type="number"]'));
        for (const [name, delta] of [['Banana', -3], ['Café molido', 1]]) {
          const input = row(name).querySelector('input[type="number"]');
          set.call(input, String(Number(input.value) + delta));
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await sleep(500);
      await shot('stock/conteo-fisico');
    },
    'stock/transferencia': async () => {
      await go('/stock/transfer');
      await clickText(page, 'Buscar producto…', 'button span');
      await page.type('input[placeholder="Buscar por SKU, nombre, marca…"]', 'BEB-002');
      await sleep(1500);
      await page.evaluate(() => {
        const opt = [...document.querySelectorAll('[role="option"]')].find((o) => o.innerText.includes('Agua mineral'));
        if (!opt) throw new Error('No encontré el producto');
        opt.click();
      });
      await sleep(500);
      await pickListbox(page, 'Origen *', 'Depósito');
      await pickListbox(page, 'Destino *', 'Salón de ventas');
      await sleep(1000);
      await page.type('input[name="quantity"]', '24');
      await page.type('input[name="reason"]', 'Reposición de góndola');
      await sleep(400);
      await shot('stock/transferencia');
    },
    'stock/por-deposito': async () => {
      await go('/stock');
      await clickText(page, 'Por depósito');
      await sleep(1000);
      await shot('stock/por-deposito');
    },
    'stock/movimientos-transferencia': async () => {
      await go('/stock/movements');
      await shot('stock/movimientos-transferencia');
    },
    'finanzas/cheque-cobro': async () => {
      await go(`/invoices/${ccConSaldo.id}`, 1050);
      await clickText(page, 'Registrar cobro');
      await sleep(800);
      await clickText(page, 'Cheque', '[role="dialog"] button');
      await sleep(400);
      await page.type('[role="dialog"] input[placeholder="Banco"]', '0007');
      await page.type('[role="dialog"] input[placeholder="Suc."]', '0285');
      await page.type('[role="dialog"] input[placeholder="N° cheque"]', '00045902');
      await page.evaluate(() => {
        const input = document.querySelector('[role="dialog"] input[type="date"]');
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const d = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
        set.call(input, d);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(400);
      await shot('finanzas/cheque-cobro', { modal: true });
    },
    'finanzas/cheques-cartera': async () => { await go('/banco-cheques', 1000); await shot('finanzas/cheques-cartera'); },
    'finanzas/cheque-depositar': async () => {
      const [cuenta] = list(await api('/banks'));
      await go('/banco-cheques', 1000);
      await openChequeMenu('0007-0285-00045871');
      await clickText(page, 'Marcar como depositado');
      await sleep(600);
      await pickListbox(page, 'Cuenta bancaria', `${cuenta.name} — ${cuenta.bank}`);
      await sleep(300);
      await shot('finanzas/cheque-depositar', { modal: true });
    },
    'finanzas/cheque-rechazar': async () => {
      await go('/banco-cheques', 1000);
      await openChequeMenu('0007-0285-00045871');
      await clickText(page, 'Marcar como rechazado');
      await sleep(600);
      await shot('finanzas/cheque-rechazar', { modal: true });
    },
    'finanzas/banco-rechazo': async () => {
      const [cuenta] = list(await api('/banks'));
      await go(`/banks/${cuenta.id}`);
      await shot('finanzas/banco-rechazo');
    },
    'config/empresa': async () => {
      await go('/settings', 1250);
      await clickText(page, 'Empresa');
      await sleep(1000);
      await shot('config/empresa');
    },
    'config/cobros-facturacion': async () => {
      await go('/settings', 1050);
      await clickText(page, 'Operaciones');
      await sleep(1000);
      await shot('config/cobros-facturacion');
    },
    'config/usuarios': async () => {
      await go('/settings', 1000);
      await clickText(page, 'Usuarios');
      await sleep(1000);
      await shot('config/usuarios');
    },
    'compras/facturas-lista': async () => { await go('/purchase-invoices'); await shot('compras/facturas-lista'); },
    'compras/factura-compra': async () => {
      await go(`/purchase-invoices/${facturaDistribuidora.id}/edit`, 1000);
      await shot('compras/factura-compra');
    },
    'compras/orden-pago-formulario': async () => {
      await go(`/orden-pagos/new?supplierId=${distribuidora.id}&invoices=${facturaDistribuidora.id}`, 1000);
      await sleep(800);
      // Pago por transferencia: medio de pago y cuenta bancaria (selects nativos).
      const setSelect = (aria, pick) => page.evaluate((aria, pick) => {
        const sel = document.querySelector(`select[aria-label="${aria}"]`);
        const opt = [...sel.options].find((o) => o.value && (pick ? o.value === pick : true));
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, opt.value);
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, aria, pick);
      await setSelect('Medio de pago', 'BANK_TRANSFER');
      await sleep(400);
      await setSelect('Cuenta bancaria', null);
      await page.type('input[aria-label="Referencia / N° operación"]', 'Transf. 781205');
      await sleep(400);
      await shot('compras/orden-pago-formulario');
    },
    'compras/orden-pago-detalle': async () => { await go(`/orden-pagos/${ordenPago.id}`); await shot('compras/orden-pago-detalle'); },
    'finanzas/caja-detalle': async () => { await go(`/cash-registers/${caja.id}`); await shot('finanzas/caja-detalle'); },
    'finanzas/caja-retiro': async () => {
      await go(`/cash-registers/${caja.id}`);
      await clickText(page, 'Retiro / Ingreso');
      await shot('finanzas/caja-retiro', { modal: true });
    },
    'finanzas/caja-cierre': async () => {
      await go(`/cash-registers/${caja.id}`);
      await clickText(page, 'Cerrar caja');
      await sleep(1200);
      await shot('finanzas/caja-cierre', { modal: true });
    },
    'ventas/cuentas-corrientes': async () => { await go('/current-accounts'); await shot('ventas/cuentas-corrientes'); },
    'ventas/cuenta-corriente-cliente': async () => { await go(`/current-accounts/${almacen.id}`); await shot('ventas/cuenta-corriente-cliente'); },
    'fiscal/libro-iva': async () => { await go('/iva'); await shot('fiscal/libro-iva'); },

    // ── Notas de crédito ──
    'ventas/nc-formulario': async () => {
      const nc = await api(`/invoices/${ncMaria.id}`);
      await go(`/invoices/${nc.originInvoiceId}`, 1000);
      await clickText(page, 'Más');
      await clickText(page, 'Generar nota de crédito', '[role="menuitem"]');
      await sleep(1500);
      // La NC sale con todos los ítems de la factura: se devuelven solo 2 yogures.
      const rowOf = (sku) => page.evaluateHandle((sku) => {
        let el = [...document.querySelectorAll('span, div')].find((e) => e.textContent.trim() === sku && !e.children.length);
        while (el && el.querySelectorAll('input').length < 3) el = el.parentElement;
        return el;
      }, sku);
      for (const sku of ['LIM-001', 'ALM-007']) {
        const row = await rowOf(sku);
        await row.evaluate((r) => { const b = [...r.querySelectorAll('button')].pop(); b.click(); });
        await sleep(400);
      }
      const yogur = await rowOf('LAC-002');
      const qty = await yogur.$('input');
      await qty.click({ clickCount: 3 });
      await qty.type('2');
      await page.mouse.click(700, 960); // fuera de la tabla: Tab agregaría una fila vacía
      await sleep(500);
      await shot('ventas/nc-formulario');
    },
    'ventas/nc-detalle': async () => { await go(`/invoices/${ncMaria.id}`); await shot('ventas/nc-detalle'); },
    'ventas/nc-devolucion': async () => {
      await go(`/invoices/${ncMaria.id}`);
      await clickText(page, 'Registrar devolución');
      await sleep(800);
      await shot('ventas/nc-devolucion', { modal: true });
    },

    // ── Remitos ──
    'ventas/remitos-lista': async () => { await go('/remitos'); await shot('ventas/remitos-lista'); },
    'ventas/remito-formulario': async () => {
      await go('/remitos/new');
      await clickText(page, 'Buscar cliente…', 'button span');
      await page.type('input[placeholder="Buscar por nombre o CUIT…"]', 'FARO');
      await sleep(1200);
      await clickText(page, 'BAR EL FARO', 'button p');
      await page.type('input[placeholder="Ej: Transporte propio"]', 'Reparto propio');
      const scan = 'input[placeholder^="Escanear código"]';
      for (const code of ['12*BEB-001', '12*BEB-002', '6*ALM-008']) {
        await page.click(scan);
        await page.type(scan, code);
        await page.keyboard.press('Enter');
        await sleep(900);
      }
      await shot('ventas/remito-formulario');
    },
    'ventas/remito-entrega': async () => {
      await go(`/remitos/${remitoReserva.id}`);
      await shot('ventas/remito-reserva');
      await clickText(page, 'Registrar entrega');
      await sleep(600);
      await shot('ventas/remito-entrega', { modal: true });
    },
    'ventas/remitos-facturar': async () => {
      await go(`/remitos/${remitoLibre.id}`);
      await clickText(page, 'Facturar');
      await sleep(1000);
      await page.evaluate(() => document.querySelectorAll('[role="dialog"] input[type="checkbox"]').forEach((c) => { if (!c.checked) c.click(); }));
      await sleep(400);
      await shot('ventas/remitos-facturar', { modal: true });
    },

    // ── Presupuestos y órdenes de pedido ──
    'ventas/presupuesto-formulario': async () => { await go(`/budgets/${presupuestoBorrador.id}/edit`, 1000); await shot('ventas/presupuesto-formulario'); },
    'ventas/presupuesto-detalle': async () => {
      await go(`/budgets/${presupuestoEnviado.id}`);
      await clickText(page, 'Cambiar estado');
      await shot('ventas/presupuesto-detalle');
    },
    'ventas/orden-pedido-detalle': async () => { await go(`/orden-pedidos/${ordenPedido.id}`, 1000); await shot('ventas/orden-pedido-detalle'); },
    'ventas/orden-pedido-facturar': async () => {
      await go(`/orden-pedidos/${ordenPedido.id}`);
      await clickText(page, 'Generar factura');
      await sleep(600);
      await shot('ventas/orden-pedido-facturar', { modal: true });
    },
    // ── Clientes y proveedores ──
    'clientes/clientes-lista': async () => { await go('/customers'); await shot('clientes/clientes-lista'); },
    'clientes/cliente-formulario': async () => { await go('/customers/new', 1000); await shot('clientes/cliente-formulario'); },
    'clientes/cliente-ficha': async () => { await go(`/customers/${kiosco.id}`); await shot('clientes/cliente-ficha'); },
    'compras/proveedor-ficha': async () => { await go(`/suppliers/${distribuidora.id}`); await shot('compras/proveedor-ficha'); },
    'compras/proveedor-cuenta': async () => { await go(`/supplier-accounts/${distribuidora.id}`); await shot('compras/proveedor-cuenta'); },
    // ── Recibos e imputaciones ──
    'ventas/recibo-detalle': async () => { await go(`/recibos/${reciboCobro.id}`); await shot('ventas/recibo-detalle'); },
    'ventas/imputaciones': async () => {
      await go(`/current-accounts/${bar.id}`);
      // El panel arranca abierto: solo se baja hasta él.
      await page.evaluate(() => {
        const h = [...document.querySelectorAll('h3')].find((x) => x.innerText.includes('Imputaciones realizadas'));
        if (h) h.scrollIntoView({ block: 'start' });
      });
      await sleep(500);
      await shot('ventas/imputaciones');
    },
    // ── Recepción de mercadería ──
    'compras/remitos-compra-lista': async () => { await go('/purchase-remitos'); await shot('compras/remitos-compra-lista'); },
    'compras/recepcion-desde-factura': async () => {
      await go(`/purchase-invoices/${facturaSinRecibir.id}`);
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().startsWith('Registrar mercadería'));
        if (b) b.click();
      });
      await sleep(1800);
      await shot('compras/recepcion-desde-factura');
    },
    'compras/recepcion-pendiente': async () => { await go(`/purchase-remitos/${recepcionPendiente.id}`); await shot('compras/recepcion-pendiente'); },
    // ── Reportes ──
    'reportes/indice': async () => { await go('/reports'); await shot('reportes/indice'); },
    'reportes/ventas': async () => { await go('/reports/sales'); await shot('reportes/ventas'); },
    'reportes/deudores': async () => {
      await go('/reports/accounts-receivable');
      await clickText(page, 'Generar');
      await sleep(1200);
      await shot('reportes/deudores');
    },
    'reportes/antiguedad': async () => { await go('/reports/cc-aging'); await shot('reportes/antiguedad'); },
    'reportes/rentabilidad': async () => {
      await go('/reports/profitability');
      await clickText(page, 'Generar');
      await sleep(1200);
      await shot('reportes/rentabilidad');
    },
    'reportes/valorizacion': async () => {
      await go('/reports/stock-valuation');
      await clickText(page, 'Generar');
      await sleep(1200);
      await shot('reportes/valorizacion');
    },
    // ── Bancos ──
    'finanzas/bancos-cuentas': async () => { await go('/banks'); await shot('finanzas/bancos-cuentas'); },
    'finanzas/banco-cuenta-detalle': async () => { await go(`/banks/${cuentaBanco.id}`); await shot('finanzas/banco-cuenta-detalle'); },
    'finanzas/banco-movimiento': async () => {
      await go(`/banks/${cuentaBanco.id}`);
      await clickText(page, 'Movimiento');
      await shot('finanzas/banco-movimiento', { modal: true });
    },
    // ── Catálogo ──
    'catalogo/importar-productos': async () => {
      await go('/products');
      await page.click('button[aria-label="Más acciones"]');
      await sleep(400);
      await clickText(page, 'Importar CSV');
      await sleep(500);
      await shot('catalogo/importar-productos');
    },
    'catalogo/lista-precios': async () => { await go('/products/price-list'); await shot('catalogo/lista-precios'); },
    'catalogo/lista-precios-ajuste': async () => {
      await go('/products/price-list');
      await page.evaluate(() => { const c = document.querySelector('thead input[type="checkbox"]'); if (c) c.click(); });
      await sleep(600);
      await clickText(page, 'Ajustar en pesos');
      await sleep(600);
      await page.type('#adj-value', '8'); // aumento del 8 % para ver la vista previa
      await sleep(800);
      await shot('catalogo/lista-precios-ajuste', { modal: true });
    },
    'catalogo/categorias': async () => { await go('/categories'); await shot('catalogo/categorias'); },
    // ── Stock ──
    'stock/lotes': async () => { await go('/stock/lots'); await shot('stock/lotes'); },
    'stock/inteligente': async () => { await go('/stock/intelligence'); await shot('stock/inteligente'); },
    // Abonos: ocultos en la app por ahora (sin rutas), no se capturan.
    // ── Retenciones y tarjetas ──
    'compras/proveedor-retenciones': async () => {
      await go(`/suppliers/${distribuidora.id}`);
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().startsWith('Retenciones'));
        if (b) b.click();
      });
      await sleep(900);
      await shot('compras/proveedor-retenciones');
    },
    'reportes/retenciones': async () => {
      await go('/reports/retentions');
      await clickText(page, 'Generar');
      await sleep(1200);
      await shot('reportes/retenciones');
    },
    'finanzas/tarjetas': async () => { await go('/cards'); await shot('finanzas/tarjetas'); },
    // ── Tanda 5: uso diario ──
    'compras/nc-proveedor': async () => { await go(`/purchase-invoices/${ncProveedor.id}`); await shot('compras/nc-proveedor'); },
    'compras/nc-proveedor-formulario': async () => {
      await go('/purchase-invoices/new', 700);
      await clickText(page, 'N. crédito');
      await sleep(500);
      await shot('compras/nc-proveedor-formulario');
    },
    'ventas/notas-internas': async () => { await go('/internal-notes'); await shot('ventas/notas-internas'); },
    'ventas/nota-interna-nueva': async () => {
      await go('/internal-notes?entity=CUSTOMER');
      await clickText(page, 'Nueva nota');
      await sleep(600);
      await shot('ventas/nota-interna-nueva', { modal: true });
    },
    'finanzas/motivos-caja': async () => { await go('/cash-movement-reasons'); await shot('finanzas/motivos-caja'); },
    'ventas/ventas-pendientes': async () => { await go('/ventas-pendientes'); await shot('ventas/ventas-pendientes'); },
    'inicio/inicio': async () => { await go('/'); await shot('inicio/inicio'); },
    'inicio/estadisticas': async () => { await go('/dashboard', 1400); await shot('inicio/estadisticas'); },
    // ── Tanda 5: impresión y envío ──
    'config/impresion': async () => {
      await go('/settings', 1250);
      await clickText(page, 'Operaciones');
      await sleep(800);
      await clickStarts(page, 'Impresión');
      await sleep(1000);
      await shot('config/impresion');
    },
    'config/recargo-horario': async () => {
      await go('/settings', 800);
      await clickText(page, 'Operaciones');
      await sleep(800);
      await clickStarts(page, 'Recargo por horario');
      await sleep(1000);
      await shot('config/recargo-horario');
    },
    'config/correo': async () => {
      await go('/settings', 800);
      await clickText(page, 'Correo');
      await sleep(1000);
      await shot('config/correo');
    },
    'ventas/enviar-correo': async () => {
      await go(`/invoices/${facturaMail.id}`);
      await clickText(page, 'Enviar');
      await sleep(600);
      await shot('ventas/enviar-correo', { modal: true });
    },
    // ── Tanda 5: fiscal ──
    'fiscal/modo-fiscal': async () => {
      await go('/invoices');
      await page.keyboard.down('Control'); await page.keyboard.press('KeyM'); await page.keyboard.up('Control');
      await sleep(700);
      await shot('fiscal/modo-fiscal');
      await page.keyboard.press('Escape');
    },
    'fiscal/pendientes-arca': async () => {
      await go('/invoices');
      await clickStarts(page, 'Pendientes de ARCA');
      await sleep(1200);
      await page.evaluate(() => { const c = document.querySelectorAll('tbody input[type="checkbox"]'); [...c].slice(0, 2).forEach((x) => x.click()); });
      await sleep(500);
      await shot('fiscal/pendientes-arca');
    },
    'fiscal/lote-arca': async () => {
      await go('/invoices');
      await clickStarts(page, 'Pendientes de ARCA');
      await sleep(1200);
      await page.evaluate(() => { const c = document.querySelectorAll('tbody input[type="checkbox"]'); [...c].slice(0, 2).forEach((x) => x.click()); });
      await sleep(500);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().startsWith('Emitir ante ARCA')); if (b) b.click(); });
      await sleep(800);
      await shot('fiscal/lote-arca', { modal: true }); // solo el paso de confirmación: no se emite nada
    },
  };
  if (!etapa8) {
    for (const k of ['compras/nc-proveedor', 'compras/nc-proveedor-formulario', 'ventas/notas-internas', 'ventas/nota-interna-nueva', 'finanzas/motivos-caja']) delete shots[k];
    console.warn('Faltan datos de la etapa 8 (corré seed-demo.cjs): se omiten esas capturas.');
  }
  if (!etapa7) {
    for (const k of Object.keys(shots)) if (/banco-cuenta|bancos-cuentas|banco-movimiento|importar-productos|lista-precios|categorias|lotes|inteligente|abono|retenciones|tarjetas/.test(k)) delete shots[k];
    console.warn('Faltan datos de la etapa 7 (corré seed-demo.cjs): se omiten esas capturas.');
  }
  if (!etapa6) {
    for (const k of Object.keys(shots)) if (/clientes\/|proveedor-|recibo-detalle|imputaciones|recepcion|remitos-compra|reportes\//.test(k)) delete shots[k];
    console.warn('Faltan datos de la etapa 6 (corré seed-demo.cjs): se omiten esas capturas.');
  }
  if (!etapa3) {
    for (const k of Object.keys(shots)) if (/nc-|remito|presupuesto|orden-pedido/.test(k)) delete shots[k];
    console.warn('Faltan datos de la etapa 3 (corré seed-demo.cjs): se omiten esas capturas.');
  }

  let failed = 0;
  for (const [name, fn] of Object.entries(shots)) {
    if (filter && !name.includes(filter)) continue;
    try { await fn(); } catch (e) { failed++; console.error('  ✗', name, '—', e.message); }
  }
  await browser.close();
  if (failed) process.exit(1);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
