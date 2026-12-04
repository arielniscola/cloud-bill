// xlsx-js-style: misma API que SheetJS, pero escribe estilos (bordes, fuentes,
// rellenos). La edición comunitaria de `xlsx` los descarta al guardar.
import XLSX from 'xlsx-js-style';
import type { IvaComprasRow, IvaVentasRow } from '../types';

// ── Mapeo de tipos de comprobante ───────────────────────────────────────────
const TYPE_ABBR: Record<string, string> = {
  FACTURA_A: 'FA', FACTURA_B: 'FB', FACTURA_C: 'FC',
  NOTA_CREDITO_A: 'NCA', NOTA_CREDITO_B: 'NCB', NOTA_CREDITO_C: 'NCC',
  NOTA_DEBITO_A: 'NDA', NOTA_DEBITO_B: 'NDB', NOTA_DEBITO_C: 'NDC',
};
const TYPE_FULL: Record<string, string> = {
  FACTURA_A: 'FACTURA A', FACTURA_B: 'FACTURA B', FACTURA_C: 'FACTURA C',
  NOTA_CREDITO_A: 'NOTA DE CREDITO A', NOTA_CREDITO_B: 'NOTA DE CREDITO B', NOTA_CREDITO_C: 'NOTA DE CREDITO C',
  NOTA_DEBITO_A: 'NOTA DE DEBITO A', NOTA_DEBITO_B: 'NOTA DE DEBITO B', NOTA_DEBITO_C: 'NOTA DE DEBITO C',
};
const abbr = (t: string) => TYPE_ABBR[t] ?? t;
const full = (t: string) => TYPE_FULL[t] ?? t;

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const fmtDate = (d: string) => new Date(d).toLocaleDateString('es-AR');

// ── Estilos ─────────────────────────────────────────────────────────────────
const CURRENCY_FMT = '"$"#,##0.00;[Red]-"$"#,##0.00';
const PERCENT_FMT = '0.00"%"';
const FONT = 'Calibri';

const C = {
  title:      'FF1E3A8A', // azul oscuro
  headerBg:   'FF3730A3', // índigo
  headerFg:   'FFFFFFFF',
  sectionBg:  'FFE0E7FF', // índigo claro
  sectionFg:  'FF1E1B4B',
  zebra:      'FFF8FAFC',
  totalBg:    'FFC7D2FE',
  border:     'FFCBD5E1',
  borderDark: 'FF6366F1',
  muted:      'FF64748B',
};

const thin = (rgb = C.border) => ({ style: 'thin', color: { rgb } });
const box = (rgb = C.border) => ({ top: thin(rgb), bottom: thin(rgb), left: thin(rgb), right: thin(rgb) });

type Role = 'title' | 'subtitle' | 'header' | 'data' | 'section' | 'sectionRow' | 'total' | 'blank';
type Kind = 'text' | 'money' | 'percent' | 'center';

interface Row { role: Role; cells: unknown[] }

// Bloques de totales de IVA: [descripción, -, -, -, Neto, Alícuota, Total IVA].
const BLOCK_KINDS: Kind[] = ['text', 'text', 'text', 'text', 'money', 'percent', 'money'];

/**
 * Arma una hoja a partir de filas con rol. Cada rol tiene su estilo; `kinds`
 * dice cómo se muestra cada columna de las filas de datos (texto, moneda…).
 */
class SheetBuilder {
  private rows: Row[] = [];
  private merges: XLSX.Range[] = [];

  constructor(private readonly width: number) {}

  title(text: string) { this.mergeRow(text, 'title'); return this; }
  subtitle(text: string) { this.mergeRow(text, 'subtitle'); return this; }
  blank() { this.rows.push({ role: 'blank', cells: [] }); return this; }
  header(cells: unknown[]) { this.rows.push({ role: 'header', cells }); return this; }
  data(cells: unknown[]) { this.rows.push({ role: 'data', cells }); return this; }
  /** Título de un bloque de totales, con sus propios encabezados de columna. */
  section(cells: unknown[]) { this.rows.push({ role: 'section', cells }); return this; }
  sectionRow(cells: unknown[]) { this.rows.push({ role: 'sectionRow', cells }); return this; }
  total(cells: unknown[]) { this.rows.push({ role: 'total', cells }); return this; }

  private mergeRow(text: string, role: Role) {
    const r = this.rows.length;
    this.rows.push({ role, cells: [text] });
    this.merges.push({ s: { r, c: 0 }, e: { r, c: this.width - 1 } });
  }

  build(kinds: Kind[], widths: number[], opts: { autofilterHeader?: boolean } = {}): XLSX.WorkSheet {
    const ws = XLSX.utils.aoa_to_sheet(this.rows.map((r) => r.cells));
    let dataIndex = 0;
    let headerRow = -1;
    let lastDataRow = -1;

    this.rows.forEach((row, r) => {
      if (row.role === 'header' && headerRow < 0) headerRow = r;
      if (row.role === 'data') lastDataRow = r;
      const zebra = row.role === 'data' && dataIndex++ % 2 === 1;
      const span = row.role === 'title' || row.role === 'subtitle' ? 1 : this.width;

      for (let c = 0; c < span; c++) {
        const ref = XLSX.utils.encode_cell({ r, c });
        const raw = row.cells[c];
        const cell = (ws[ref] ?? (ws[ref] = { t: 's', v: '' })) as XLSX.CellObject;
        const kind = (row.role === 'section' || row.role === 'sectionRow' ? BLOCK_KINDS[c] : kinds[c]) ?? 'text';
        const isNumber = cell.t === 'n';
        const align = { vertical: 'center' as const, horizontal: isNumber ? 'right' as const : kind === 'center' ? 'center' as const : 'left' as const };

        switch (row.role) {
          case 'title':
            cell.s = { font: { name: FONT, sz: 16, bold: true, color: { rgb: C.title } }, alignment: { vertical: 'center' } };
            break;
          case 'subtitle':
            cell.s = { font: { name: FONT, sz: 10, italic: true, color: { rgb: C.muted } } };
            break;
          case 'header':
            cell.s = {
              font: { name: FONT, sz: 11, bold: true, color: { rgb: C.headerFg } },
              fill: { patternType: 'solid', fgColor: { rgb: C.headerBg } },
              alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
              border: box(C.headerBg),
            };
            break;
          case 'section':
            cell.s = {
              font: { name: FONT, sz: 11, bold: true, color: { rgb: C.sectionFg } },
              fill: { patternType: 'solid', fgColor: { rgb: C.sectionBg } },
              alignment: { vertical: 'center', horizontal: c === 0 ? 'left' : 'center' },
              border: box(C.borderDark),
            };
            break;
          case 'data':
          case 'sectionRow':
            cell.s = {
              font: { name: FONT, sz: 10 },
              alignment: align,
              border: box(),
              ...(zebra ? { fill: { patternType: 'solid', fgColor: { rgb: C.zebra } } } : {}),
              ...(isNumber ? { numFmt: kind === 'percent' ? PERCENT_FMT : CURRENCY_FMT } : {}),
            };
            break;
          case 'total':
            cell.s = {
              font: { name: FONT, sz: 11, bold: true, color: { rgb: C.sectionFg } },
              fill: { patternType: 'solid', fgColor: { rgb: C.totalBg } },
              alignment: align,
              border: { top: { style: 'medium', color: { rgb: C.borderDark } }, bottom: { style: 'double', color: { rgb: C.borderDark } }, left: thin(C.borderDark), right: thin(C.borderDark) },
              ...(isNumber ? { numFmt: CURRENCY_FMT } : {}),
            };
            break;
        }
        if (row.role === 'blank' && (raw === undefined || raw === '')) delete ws[ref];
      }
    });

    ws['!merges'] = this.merges;
    ws['!cols'] = widths.map((wch) => ({ wch }));
    ws['!rows'] = this.rows.map((r) => (r.role === 'title' ? { hpt: 26 } : r.role === 'header' ? { hpt: 22 } : {}));
    if (opts.autofilterHeader && headerRow >= 0) {
      ws['!autofilter'] = {
        ref: XLSX.utils.encode_range({ s: { r: headerRow, c: 0 }, e: { r: Math.max(headerRow, lastDataRow), c: this.width - 1 } }),
      };
    }
    return ws;
  }
}

// ── Bloques comunes ─────────────────────────────────────────────────────────
type Alicuota = { rate: number; neto: number; iva: number };
type WithAlicuotas = { tipo: string; alicuotas: Alicuota[] };

/** "Totales de IVA discriminados" (por tipo + alícuota) y "Totales por alícuota". */
function addIvaBlocks(b: SheetBuilder, rows: WithAlicuotas[], width: number) {
  const pad = (cells: unknown[]) => [...cells, ...Array(Math.max(0, width - cells.length)).fill('')];

  const byType = new Map<string, Map<number, { neto: number; iva: number }>>();
  const byRate = new Map<number, { neto: number; iva: number }>();
  for (const r of rows) {
    const m = byType.get(r.tipo) ?? new Map();
    for (const a of r.alicuotas) {
      const t = m.get(a.rate) ?? { neto: 0, iva: 0 };
      t.neto += a.neto; t.iva += a.iva;
      m.set(a.rate, t);
      const g = byRate.get(a.rate) ?? { neto: 0, iva: 0 };
      g.neto += a.neto; g.iva += a.iva;
      byRate.set(a.rate, g);
    }
    byType.set(r.tipo, m);
  }

  b.blank().section(pad(['Totales de IVA discriminados', '', '', '', 'Neto', 'Alícuota', 'Total IVA']));
  for (const [tipo, m] of byType) {
    for (const [rate, v] of [...m.entries()].sort((x, y) => x[0] - y[0])) {
      b.sectionRow(pad([full(tipo), '', '', '', v.neto, rate, v.iva]));
    }
  }

  b.blank().section(pad(['Totales por alícuota', '', '', '', 'Neto', 'Alícuota', 'Total IVA']));
  const rates = [...byRate.entries()].sort((x, y) => x[0] - y[0]);
  for (const [rate, v] of rates) {
    b.sectionRow(pad([`Alícuota ${rate}%`, '', '', '', v.neto, rate, v.iva]));
  }
  b.total(pad(['Total', '', '', '',
    rates.reduce((s, [, v]) => s + v.neto, 0), '', rates.reduce((s, [, v]) => s + v.iva, 0)]));
}

const periodLabel = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`;
const generatedLabel = (count: number, noun: string) =>
  `${count} ${noun} · Generado el ${new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}`;

// ── Libro IVA Compras ───────────────────────────────────────────────────────
function buildComprobantesCompras(rows: IvaComprasRow[], year: number, month: number): XLSX.WorkSheet {
  const W = 11;
  const b = new SheetBuilder(W)
    .title(`Libro IVA Compras — ${periodLabel(year, month)}`)
    .subtitle(generatedLabel(rows.length, 'comprobantes'))
    .blank()
    .header(['Fecha', 'TC', 'Número', 'Proveedor', 'CUIT', 'Neto', 'Exento', 'IVA', 'Perc. IVA', 'Perc. IIBB', 'Total']);
  for (const r of rows) {
    b.data([
      fmtDate(r.fecha), abbr(r.tipo), r.numero, r.proveedor, r.cuitProveedor,
      r.neto || '', r.exento || '', r.iva || '', r.percepcionIva || '', r.percepcionIIBB || '', r.total,
    ]);
  }
  const sum = (f: (r: IvaComprasRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  b.total(['TOTALES', '', '', '', '', sum((r) => r.neto), sum((r) => r.exento), sum((r) => r.iva),
    sum((r) => r.percepcionIva), sum((r) => r.percepcionIIBB), sum((r) => r.total)]);

  addIvaBlocks(b, rows, W);

  const kinds: Kind[] = ['center', 'center', 'center', 'text', 'center', 'money', 'money', 'money', 'money', 'money', 'money'];
  return b.build(kinds, [12, 7, 18, 38, 15, 16, 14, 14, 13, 13, 16], { autofilterHeader: true });
}

function buildItemsCompras(rows: IvaComprasRow[], year: number, month: number): XLSX.WorkSheet {
  const W = 8;
  const b = new SheetBuilder(W)
    .title(`Libro IVA Compras por rubro — ${periodLabel(year, month)}`)
    .subtitle(generatedLabel(rows.reduce((s, r) => s + r.items.length, 0), 'ítems'))
    .blank()
    .header(['Fecha', 'TC', 'Número', 'Proveedor', 'CUIT', 'Artículo', 'Super rubro', 'Total']);
  let total = 0;
  for (const r of rows) {
    for (const it of r.items) {
      b.data([fmtDate(r.fecha), abbr(r.tipo), r.numero, r.proveedor, r.cuitProveedor, it.description, it.superRubro || 'OTROS', it.total]);
      total += it.total;
    }
  }
  b.total(['TOTAL', '', '', '', '', '', '', total]);
  return b.build(['center', 'center', 'center', 'text', 'center', 'text', 'text', 'money'], [12, 7, 18, 38, 15, 48, 18, 16], { autofilterHeader: true });
}

// ── Libro IVA Ventas ────────────────────────────────────────────────────────
function buildComprobantesVentas(rows: IvaVentasRow[], year: number, month: number): XLSX.WorkSheet {
  const W = 9;
  const b = new SheetBuilder(W)
    .title(`Libro IVA Ventas — ${periodLabel(year, month)}`)
    .subtitle(generatedLabel(rows.length, 'comprobantes'))
    .blank()
    .header(['Fecha', 'TC', 'Número', 'Cliente', 'CUIT', 'Neto', 'Exento', 'IVA', 'Total']);
  for (const r of rows) {
    b.data([fmtDate(r.fecha), abbr(r.tipo), r.numero, r.cliente, r.cuitCliente, r.neto || '', r.exento || '', r.iva || '', r.total]);
  }
  const sum = (f: (r: IvaVentasRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  b.total(['TOTALES', '', '', '', '', sum((r) => r.neto), sum((r) => r.exento), sum((r) => r.iva), sum((r) => r.total)]);

  addIvaBlocks(b, rows, W);

  const kinds: Kind[] = ['center', 'center', 'center', 'text', 'center', 'money', 'money', 'money', 'money'];
  return b.build(kinds, [12, 7, 18, 38, 15, 16, 14, 14, 16], { autofilterHeader: true });
}

function buildItemsVentas(rows: IvaVentasRow[], year: number, month: number): XLSX.WorkSheet {
  const W = 8;
  const b = new SheetBuilder(W)
    .title(`Libro IVA Ventas por rubro — ${periodLabel(year, month)}`)
    .subtitle(generatedLabel(rows.reduce((s, r) => s + r.items.length, 0), 'ítems'))
    .blank()
    .header(['Fecha', 'TC', 'Número', 'Cliente', 'CUIT', 'Artículo', 'Super rubro', 'Total']);
  let total = 0;
  for (const r of rows) {
    for (const it of r.items) {
      b.data([fmtDate(r.fecha), abbr(r.tipo), r.numero, r.cliente, r.cuitCliente, it.description, it.superRubro || 'OTROS', it.total]);
      total += it.total;
    }
  }
  b.total(['TOTAL', '', '', '', '', '', '', total]);
  return b.build(['center', 'center', 'center', 'text', 'center', 'text', 'text', 'money'], [12, 7, 18, 38, 15, 48, 18, 16], { autofilterHeader: true });
}

// ── API pública ─────────────────────────────────────────────────────────────
export function exportIvaComprasExcel(rows: IvaComprasRow[], year: number, month: number) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildComprobantesCompras(rows, year, month), 'COMPROBANTES');
  XLSX.utils.book_append_sheet(wb, buildItemsCompras(rows, year, month), 'RUBRO');
  XLSX.writeFile(wb, `IVA_COMPRAS_${MONTHS[month - 1].toUpperCase()}${year}.xlsx`);
}

export function exportIvaVentasExcel(rows: IvaVentasRow[], year: number, month: number) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildComprobantesVentas(rows, year, month), 'COMPROBANTES');
  XLSX.utils.book_append_sheet(wb, buildItemsVentas(rows, year, month), 'RUBRO');
  XLSX.writeFile(wb, `IVA_VENTAS_${MONTHS[month - 1].toUpperCase()}${year}.xlsx`);
}
