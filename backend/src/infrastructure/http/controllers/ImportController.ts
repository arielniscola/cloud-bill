import { Request, Response, NextFunction } from 'express';
import { logActivity } from '../utils/activityLog';
import { Prisma } from '@prisma/client';
import prisma from '../../database/prisma';
import { assignCustomerCode, assignSupplierCode } from '../../database/partyExtras';

import { parseCsv, pick, parseNumber } from '../utils/csvImport';
import { container } from 'tsyringe';
import { IProvinciaRepository } from '../../../domain/repositories/IProvinciaRepository';
import { normalizeProvinciaName } from '../../../shared/constants/provincias';
import { exchangeRateService } from '../../services/ExchangeRateService';
import { IProductRepository } from '../../../domain/repositories/IProductRepository';
import { randomUUID } from 'crypto';
import { companyHasModule } from '../middlewares/moduleMiddleware';
import { applyProductToxicBand } from '../../services/agroLots';
import { parseToxicBandInput, ToxicBandCode } from '../../../shared/constants/toxicBands';
import { uppercaseAfterImport } from '../../services/uppercaseTexts';

type ImportError = { row: number; message: string };

// Clave de comparacion de SKU: sin espacios sobrantes y en mayusculas. Solo se
// usa para decidir si la fila actualiza o crea; el SKU se guarda tal cual viene.
const normalizeSku = (sku: string): string => sku.trim().replace(/\s+/g, ' ').toUpperCase();

export class ImportController {

  // ── POST /products/import ─────────────────────────────────────
  async importProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      // El frontend parte archivos grandes en lotes (evita el timeout de las
      // funciones serverless) — rowOffset ajusta el número de fila reportado
      // en los errores para que coincida con el archivo original completo.
      const rowOffset = Number(req.body?.rowOffset) || 0;
      const csv = req.body?.csv as string;
      if (!csv?.trim()) {
        res.status(400).json({ status: 'error', message: 'CSV vacío o inválido' });
        return;
      }
      // Todos los lotes de un mismo archivo comparten `importRef`: en el
      // historial de precios la importación queda como UNA operación.
      const importRef = typeof req.body?.importRef === 'string' && /^[0-9a-f-]{36}$/i.test(req.body.importRef)
        ? req.body.importRef : randomUUID();
      const priceContext = { source: 'IMPORT' as const, userId: req.user?.userId, ref: importRef };
      const productRepository = container.resolve<IProductRepository>('ProductRepository');

      const { rows, malformed } = parseCsv(csv);
      if (rows.length === 0) {
        res.status(400).json({ status: 'error', message: 'El archivo no tiene filas válidas' });
        return;
      }

      // Pre-load rubros, brands and suppliers by name for this company.
      // Solo se vinculan los existentes (no se crean nuevos en la importación).
      const [rubros, brands, supplierRows] = await Promise.all([
        prisma.rubro.findMany({ where: { companyId }, select: { id: true, name: true, parentId: true } }),
        prisma.brand.findMany({ where: { companyId }, select: { id: true, name: true } }),
        prisma.supplier.findMany({ where: { companyId }, select: { id: true, name: true } }),
      ]);
      const rubroById = new Map(rubros.map((r) => [r.id, r]));
      const rubroByName = new Map<string, string>();        // nombre -> id (fallback)
      const rubroByParentChild = new Map<string, string>(); // `${padre}|${hijo}` -> id (desambigua por "super rubro")
      for (const r of rubros) {
        rubroByName.set(r.name.toLowerCase(), r.id);
        const parentName = r.parentId ? (rubroById.get(r.parentId)?.name.toLowerCase() ?? '') : '';
        if (parentName) rubroByParentChild.set(`${parentName}|${r.name.toLowerCase()}`, r.id);
      }
      const brandMap = new Map(brands.map((b) => [b.name.toLowerCase(), b.id]));
      const supplierMap = new Map(supplierRows.map((s) => [s.name.toLowerCase(), s.id]));

      // Indice de los SKU ya cargados en la empresa: el archivo se importa como
      // upsert (SKU existente actualiza, SKU nuevo crea). Se compara normalizado
      // (sin espacios sobrantes y en mayusculas) porque el mismo codigo suele
      // venir escrito distinto entre el sistema y la planilla ("ab-01" vs
      // "AB-01"); con una comparacion exacta esas filas creaban un producto
      // duplicado en vez de actualizar el existente.
      const existingProducts = await prisma.product.findMany({
        where: { companyId },
        select: { id: true, sku: true },
      });
      const productIdBySku = new Map<string, string>();
      for (const p of existingProducts) {
        const key = normalizeSku(p.sku);
        if (key && !productIdBySku.has(key)) productIdBySku.set(key, p.id);
      }

      // Productos con costo en USD: si la fila no trae "costousd", su costo en
      // pesos no se pisa con la columna "costo" (se deriva del USD).
      const dollarizedRows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM products WHERE "companyId" = ${companyId} AND "costUSD" IS NOT NULL
      `;
      const dollarizedIds = new Set(dollarizedRows.map((r) => r.id));

      // Módulo agroquímicos: la columna "banda" asigna la banda toxicológica
      // (y fuerza stock + lotes si la banda exige lote). Sin el módulo se ignora.
      const agroEnabled = await companyHasModule(companyId, 'agroquimicos');

      let created = 0;
      let updated = 0;
      let skipped  = 0;
      const errors: ImportError[] = [];

      // Cotización del día para la columna "costousd" — se pide una sola vez y
      // solo si el archivo trae algún costo en dólares.
      let usdRate: number | null | undefined;
      const getUsdRate = async (): Promise<number | null> => {
        if (usdRate === undefined) usdRate = (await exchangeRateService.getUsdRate())?.rate ?? null;
        return usdRate;
      };

      for (let i = 0; i < rows.length; i++) {
        const row    = rows[i];
        const rowNum = i + 2 + rowOffset;

        const structural = malformed.get(i);
        if (structural) { errors.push({ row: rowNum, message: structural }); skipped++; continue; }

        const sku  = pick(row, 'sku');
        const name = pick(row, 'nombre', 'name');
        if (!sku)  { errors.push({ row: rowNum, message: 'SKU requerido' });    skipped++; continue; }
        if (!name) { errors.push({ row: rowNum, message: 'Nombre requerido' }); skipped++; continue; }

        const costStr  = pick(row, 'costo', 'cost');
        const priceStr = pick(row, 'precio', 'price', 'precioventa');
        let   cost     = parseNumber(costStr  || '0');
        const price    = parseNumber(priceStr || '0');
        if (isNaN(cost)  || cost  < 0) { errors.push({ row: rowNum, message: 'Costo inválido' });  skipped++; continue; }
        if (isNaN(price) || price < 0) { errors.push({ row: rowNum, message: 'Precio inválido' }); skipped++; continue; }

        let taxRate = parseNumber(pick(row, 'iva', 'taxrate', 'tasaiva') || '21');
        // El archivo trae el IVA como fracción (0.21); lo normalizamos a porcentaje.
        if (!isNaN(taxRate) && taxRate > 0 && taxRate <= 1) taxRate = taxRate * 100;

        const usdStr = pick(row, 'preciousd', 'salepriceusd', 'preciosivausd', 'precioventausd');
        const salePriceUSD = usdStr ? parseNumber(usdStr) : NaN;
        const hasUSD = !isNaN(salePriceUSD) && salePriceUSD > 0;

        // Costo en USD: si viene, el costo en pesos se calcula con la cotización
        // del día (pisa la columna "costo"), igual que al cargarlo a mano.
        const costUsdStr = pick(row, 'costousd', 'costusd');
        const costUSD = costUsdStr ? parseNumber(costUsdStr) : NaN;
        if (costUsdStr && (isNaN(costUSD) || costUSD < 0)) { errors.push({ row: rowNum, message: 'Costo USD inválido' }); skipped++; continue; }
        const hasCostUSD = !isNaN(costUSD) && costUSD > 0;
        const costUsdRate = hasCostUSD ? await getUsdRate() : null;
        if (hasCostUSD && costUsdRate) cost = Math.round(costUSD * costUsdRate * 100) / 100;

        const rubroName      = pick(row, 'rubro').toLowerCase();
        const superRubroName = pick(row, 'superrubro', 'rubropadre').toLowerCase();
        const brandName      = pick(row, 'marca', 'brand').toLowerCase();
        const supplierName   = pick(row, 'proveedor', 'supplier').toLowerCase();
        let rubroId: string | null = null;
        if (rubroName) {
          if (superRubroName) rubroId = rubroByParentChild.get(`${superRubroName}|${rubroName}`) ?? null;
          if (!rubroId) rubroId = rubroByName.get(rubroName) ?? null;
        }
        const brandId = brandName ? (brandMap.get(brandName) ?? null) : null;
        const supplierId = supplierName ? (supplierMap.get(supplierName) ?? null) : null;

        const unit          = pick(row, 'unidad', 'unit')                          || 'UN';
        const barcode       = pick(row, 'codigobarras', 'barcode')                  || null;
        const description   = pick(row, 'descripcion', 'description')               || null;
        // "Cod prov" del archivo → notas internas (solo al crear, ver abajo)
        const internalNotes = pick(row, 'notasinternas', 'codprov', 'internalnotes', 'codigoproveedor') || null;

        let band: ToxicBandCode | null | undefined;
        if (agroEnabled) {
          const rawBand = pick(row, 'banda', 'bandatoxicologica', 'clasetoxicologica', 'toxicband');
          const parsed = parseToxicBandInput(rawBand);
          if (parsed === 'INVALID') {
            errors.push({ row: rowNum, message: `Banda "${rawBand}" no reconocida (usar Ia, Ib, II, III, IV o "sin banda")` });
            skipped++; continue;
          }
          band = parsed;
        }

        try {
          // Upsert por SKU dentro de la empresa (ver indice mas arriba)
          const skuKey = normalizeSku(sku);
          const existingId = productIdBySku.get(skuKey);
          // Una sola sentencia por producto (vía repositorio, en SQL crudo):
          // así el historial de precios registra un único cambio, con la
          // importación como origen. supplierId solo se pisa si el archivo trajo
          // un proveedor reconocido, para no borrar uno ya cargado a mano.
          const usdFields = hasCostUSD
            ? { costUSD: new Prisma.Decimal(costUSD), costUsdRate: costUsdRate != null ? new Prisma.Decimal(costUsdRate) : null }
            : {};
          if (existingId) {
            await productRepository.update(existingId, {
              name,
              description,
              ...((hasCostUSD || !dollarizedIds.has(existingId)) && { cost: new Prisma.Decimal(cost) }),
              ...usdFields,
              price: new Prisma.Decimal(price),
              taxRate: new Prisma.Decimal(isNaN(taxRate) ? 21 : taxRate),
              unit,
              ...(barcode     && { barcode }),
              ...(rubroId  && { rubroId }),
              ...(brandId     && { brandId }),
              ...(supplierId  && { supplierId }),
              ...(hasUSD && { salePriceUSD: new Prisma.Decimal(salePriceUSD) }),
              // internalNotes NO se pisa al actualizar (preserva notas cargadas en la app)
              priceContext,
            } as any);
            if (band !== undefined) await applyProductToxicBand(existingId, band);
            updated++;
          } else {
            const createdProduct = await productRepository.create({
              sku,
              name,
              description,
              cost:  new Prisma.Decimal(cost),
              ...usdFields,
              price: new Prisma.Decimal(price),
              taxRate: new Prisma.Decimal(isNaN(taxRate) ? 21 : taxRate),
              unit,
              barcode,
              rubroId,
              brandId,
              supplierId,
              salePriceUSD: hasUSD ? new Prisma.Decimal(salePriceUSD) : null,
              internalNotes,
              companyId,
              priceContext,
            } as any);
            // Si el archivo repite el mismo SKU mas abajo, la segunda fila tiene
            // que actualizar este producto y no chocar contra el unique.
            productIdBySku.set(skuKey, createdProduct.id);
            if (band) await applyProductToxicBand(createdProduct.id, band);
            created++;
          }
        } catch (err: any) {
          const msg = (err?.code === 'P2002' || err?.meta?.code === '23505') ? 'Ya existe un producto con este SKU' : (err?.message ?? 'Error al procesar');
          errors.push({ row: rowNum, message: msg });
          skipped++;
        }
      }

      logActivity(req, {
        action: 'CREATE', entity: 'Product', entityId: importRef,
        description: `Importación de productos${rowOffset ? ` (desde la fila ${rowOffset + 2})` : ''}: ${created} creados, ${updated} actualizados, ${skipped} omitidos`,
        metadata: { importRef, created, updated, skipped, rows: rows.length },
      });
      await uppercaseAfterImport(req.companyId);
      res.json({
        status: 'success',
        data: { imported: created + updated, created, updated, skipped, total: rows.length, errors },
      });
    } catch (error) {
      next(error);
    }
  }

  // ── POST /customers/import ────────────────────────────────────
  async importCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const rowOffset = Number(req.body?.rowOffset) || 0; // ver comentario en importProducts
      const csv = req.body?.csv as string;
      if (!csv?.trim()) {
        res.status(400).json({ status: 'error', message: 'CSV vacío o inválido' });
        return;
      }

      const { rows, malformed } = parseCsv(csv);
      if (rows.length === 0) {
        res.status(400).json({ status: 'error', message: 'El archivo no tiene filas válidas' });
        return;
      }

      const TAX_MAP: Record<string, string> = {
        'responsableinscripto': 'RESPONSABLE_INSCRIPTO',
        'ri': 'RESPONSABLE_INSCRIPTO',
        'monotributista': 'MONOTRIBUTISTA',
        'mono': 'MONOTRIBUTISTA',
        'exento': 'EXENTO',
        'consumidorfinal': 'CONSUMIDOR_FINAL',
        'cf': 'CONSUMIDOR_FINAL',
        '': 'CONSUMIDOR_FINAL',
      };

      // "CORDOBA" / "cordoba" → "Córdoba" del catálogo; lo que no matchea queda como vino.
      const provincias = await container.resolve<IProvinciaRepository>('ProvinciaRepository').findAll(companyId);
      const provinciaByKey = new Map(provincias.map((p) => [normalizeProvinciaName(p.name), p.name]));

      let imported = 0;
      let skipped  = 0;
      const errors: ImportError[] = [];

      for (let i = 0; i < rows.length; i++) {
        const row    = rows[i];
        const rowNum = i + 2 + rowOffset;

        const structural = malformed.get(i);
        if (structural) { errors.push({ row: rowNum, message: structural }); skipped++; continue; }

        const name = pick(row, 'nombre', 'name', 'razonsocial').toUpperCase(); // clientes siempre en mayúscula
        if (!name) { errors.push({ row: rowNum, message: 'Nombre requerido' }); skipped++; continue; }

        const taxId = pick(row, 'cuit', 'taxid', 'cuit/cuil', 'cuil') || null;

        const rawTax     = pick(row, 'condicioniva', 'taxcondition', 'condicióniva').toLowerCase().replace(/\s/g, '');
        const taxCond    = TAX_MAP[rawTax] ?? 'CONSUMIDOR_FINAL';
        const rawSale    = pick(row, 'condicionventa', 'salecondition', 'condiciónventa').toLowerCase().replace(/\s/g, '');
        const saleCond   = rawSale === 'cuentacorriente' || rawSale === 'cc' ? 'CUENTA_CORRIENTE' : 'CONTADO';

        const address    = pick(row, 'direccion', 'address')                   || null;
        const city       = pick(row, 'ciudad', 'city')                         || null;
        const rawProv    = pick(row, 'provincia', 'province')                  || null;
        const province   = rawProv ? provinciaByKey.get(normalizeProvinciaName(rawProv)) ?? rawProv : null;
        const postalCode = pick(row, 'codigopostal', 'postalcode', 'cp')       || null;
        const phone      = pick(row, 'telefono', 'phone', 'tel')               || null;
        const email      = pick(row, 'email', 'mail', 'correo')                || null;
        const notes      = pick(row, 'notas', 'notes', 'observaciones')        || null;

        try {
          // Find existing customer by taxId + companyId (or just companyId+name if no taxId)
          let existingId: string | null = null;
          if (taxId) {
            const rows2 = await prisma.$queryRaw<{ id: string }[]>`
              SELECT id FROM customers WHERE "taxId" = ${taxId} AND "companyId" = ${companyId} LIMIT 1
            `;
            existingId = rows2[0]?.id ?? null;
          }

          if (existingId) {
            // Update — use regular update for non-saleCondition fields
            await prisma.customer.update({
              where: { id: existingId },
              data: { name, address: address ?? undefined, city: city ?? undefined, province: province ?? undefined, postalCode: postalCode ?? undefined, phone: phone ?? undefined, email: email ?? undefined, notes: notes ?? undefined },
            });
            await prisma.$executeRaw`
              UPDATE customers SET "saleCondition" = ${saleCond} WHERE id = ${existingId}
            `;
          } else {
            // Create — use raw to include saleCondition (stale Prisma client workaround)
            const [row] = await prisma.$queryRaw<{ id: string }[]>`
              INSERT INTO customers (id, name, "taxId", "taxCondition", "saleCondition", address, city, province, "postalCode", phone, email, notes, "isActive", "companyId", "createdAt", "updatedAt")
              VALUES (
                gen_random_uuid(),
                ${name},
                ${taxId},
                ${taxCond}::"TaxCondition",
                ${saleCond},
                ${address},
                ${city},
                ${province},
                ${postalCode},
                ${phone},
                ${email},
                ${notes},
                true,
                ${companyId},
                NOW(), NOW()
              )
              RETURNING id
            `;
            await assignCustomerCode(row.id, companyId);
          }
          imported++;
        } catch (err: any) {
          errors.push({ row: rowNum, message: err?.message ?? 'Error al procesar' });
          skipped++;
        }
      }

      logActivity(req, {
        action: 'CREATE', entity: 'Customer', entityId: 'import',
        description: `Importación de clientes${rowOffset ? ` (desde la fila ${rowOffset + 2})` : ''}: ${imported} importados, ${skipped} omitidos`,
        metadata: { imported, skipped, rows: rows.length },
      });
      await uppercaseAfterImport(req.companyId);
      res.json({ status: 'success', data: { imported, skipped, total: rows.length, errors } });
    } catch (error) {
      next(error);
    }
  }

  // ── POST /suppliers/import ────────────────────────────────────
  async importSuppliers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const rowOffset = Number(req.body?.rowOffset) || 0; // ver comentario en importProducts
      const csv = req.body?.csv as string;
      if (!csv?.trim()) {
        res.status(400).json({ status: 'error', message: 'CSV vacío o inválido' });
        return;
      }

      const { rows, malformed } = parseCsv(csv);
      if (rows.length === 0) {
        res.status(400).json({ status: 'error', message: 'El archivo no tiene filas válidas' });
        return;
      }

      const TAX_MAP: Record<string, string> = {
        'responsableinscripto': 'RESPONSABLE_INSCRIPTO',
        'ri':                   'RESPONSABLE_INSCRIPTO',
        'monotributista':       'MONOTRIBUTISTA',
        'mono':                 'MONOTRIBUTISTA',
        'exento':               'EXENTO',
        'consumidorfinal':      'CONSUMIDOR_FINAL',
        'cf':                   'CONSUMIDOR_FINAL',
        '':                     'CONSUMIDOR_FINAL',
      };

      let imported = 0;
      let skipped  = 0;
      const errors: ImportError[] = [];

      for (let i = 0; i < rows.length; i++) {
        const row    = rows[i];
        const rowNum = i + 2 + rowOffset;

        const structural = malformed.get(i);
        if (structural) { errors.push({ row: rowNum, message: structural }); skipped++; continue; }

        const name = pick(row, 'nombre', 'name', 'razonsocial').toUpperCase(); // proveedores siempre en mayúscula
        if (!name) { errors.push({ row: rowNum, message: 'Nombre requerido' }); skipped++; continue; }

        const cuit  = pick(row, 'cuit', 'taxid') || null;
        const rawTax = pick(row, 'condicioniva', 'taxcondition', 'condicióniva').toLowerCase().replace(/\s/g, '');
        const taxCondition = TAX_MAP[rawTax] ?? 'CONSUMIDOR_FINAL';

        const address = pick(row, 'direccion', 'address') || null;
        const city    = pick(row, 'ciudad', 'city')       || null;
        const phone   = pick(row, 'telefono', 'phone', 'tel') || null;
        const email   = pick(row, 'email', 'mail', 'correo') || null;
        const notes   = pick(row, 'notas', 'notes', 'observaciones') || null;

        try {
          let existingId: string | null = null;
          if (cuit) {
            const found = await prisma.$queryRaw<{ id: string }[]>`
              SELECT id FROM suppliers WHERE cuit = ${cuit} AND "companyId" = ${companyId} LIMIT 1
            `;
            existingId = found[0]?.id ?? null;
          }

          if (existingId) {
            await prisma.$executeRaw`
              UPDATE suppliers
              SET name = ${name},
                  "taxCondition" = ${taxCondition}::"TaxCondition",
                  address = ${address},
                  city    = ${city},
                  phone   = ${phone},
                  email   = ${email},
                  notes   = ${notes},
                  "updatedAt" = NOW()
              WHERE id = ${existingId}
            `;
          } else {
            const [row] = await prisma.$queryRaw<{ id: string }[]>`
              INSERT INTO suppliers (id, name, cuit, "taxCondition", address, city, phone, email, notes, "isActive", "companyId", "createdAt", "updatedAt")
              VALUES (
                gen_random_uuid(),
                ${name},
                ${cuit},
                ${taxCondition}::"TaxCondition",
                ${address},
                ${city},
                ${phone},
                ${email},
                ${notes},
                true,
                ${companyId},
                NOW(), NOW()
              )
              RETURNING id
            `;
            await assignSupplierCode(row.id, companyId);
          }
          imported++;
        } catch (err: any) {
          errors.push({ row: rowNum, message: err?.message ?? 'Error al procesar' });
          skipped++;
        }
      }

      logActivity(req, {
        action: 'CREATE', entity: 'Supplier', entityId: 'import',
        description: `Importación de proveedores${rowOffset ? ` (desde la fila ${rowOffset + 2})` : ''}: ${imported} importados, ${skipped} omitidos`,
        metadata: { imported, skipped, rows: rows.length },
      });
      await uppercaseAfterImport(req.companyId);
      res.json({ status: 'success', data: { imported, skipped, total: rows.length, errors } });
    } catch (error) {
      next(error);
    }
  }

  // ── POST /bancos/import ───────────────────────────────────────
  // Bancos no tienen un código único confiable (el campo "code" es libre y
  // muchas veces viene vacío) — se deduplica por nombre, sin distinguir
  // mayúsculas/minúsculas, dentro de la misma empresa.
  async importBancos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId!;
      const rowOffset = Number(req.body?.rowOffset) || 0; // ver comentario en importProducts
      const csv = req.body?.csv as string;
      if (!csv?.trim()) {
        res.status(400).json({ status: 'error', message: 'CSV vacío o inválido' });
        return;
      }

      const { rows, malformed } = parseCsv(csv);
      if (rows.length === 0) {
        res.status(400).json({ status: 'error', message: 'El archivo no tiene filas válidas' });
        return;
      }

      const existing = await prisma.banco.findMany({
        where: { companyId },
        select: { id: true, name: true },
      });
      const byName = new Map(existing.map((b) => [b.name.trim().toLowerCase(), b.id]));

      let imported = 0;
      let skipped  = 0;
      const errors: ImportError[] = [];

      for (let i = 0; i < rows.length; i++) {
        const row    = rows[i];
        const rowNum = i + 2 + rowOffset;

        const structural = malformed.get(i);
        if (structural) { errors.push({ row: rowNum, message: structural }); skipped++; continue; }

        const name = pick(row, 'nombre', 'name', 'banco');
        if (!name) { errors.push({ row: rowNum, message: 'Nombre requerido' }); skipped++; continue; }

        const code     = pick(row, 'codigo', 'code') || null;
        const sucursal = pick(row, 'sucursal', 'branch') || null;

        try {
          const existingId = byName.get(name.trim().toLowerCase());
          if (existingId) {
            await prisma.banco.update({
              where: { id: existingId },
              data: { code: code ?? undefined, sucursal: sucursal ?? undefined },
            });
          } else {
            const created = await prisma.banco.create({
              data: { name, code, sucursal, isActive: true, companyId },
            });
            byName.set(name.trim().toLowerCase(), created.id);
          }
          imported++;
        } catch (err: any) {
          errors.push({ row: rowNum, message: err?.message ?? 'Error al procesar' });
          skipped++;
        }
      }

      logActivity(req, {
        action: 'CREATE', entity: 'Banco', entityId: 'import',
        description: `Importación de bancos${rowOffset ? ` (desde la fila ${rowOffset + 2})` : ''}: ${imported} importados, ${skipped} omitidos`,
        metadata: { imported, skipped, rows: rows.length },
      });
      await uppercaseAfterImport(req.companyId);
      res.json({ status: 'success', data: { imported, skipped, total: rows.length, errors } });
    } catch (error) {
      next(error);
    }
  }
}
