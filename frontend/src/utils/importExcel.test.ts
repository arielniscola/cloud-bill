import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { excelFileToCsv } from './importExcel';
import { findToxicBand, TOXIC_BAND_CODES } from '../types/agro.types';

// Arma un .xlsx en memoria con la hoja "BASE DE DATOS".
function xlsxFile(rows: unknown[][]): File {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'BASE DE DATOS');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new File([buf], 'productos.xlsx');
}

const parseCsv = (csv: string) => {
  const [head, ...lines] = csv.split('\n');
  const keys = head.split(',');
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [keys[i], v])));
};

describe('importación Excel: columna banda (módulo agroquímicos)', () => {
  it('reconoce "Banda toxicológica" y pasa el valor tal cual (el backend lo interpreta)', async () => {
    const { csv, rowCount } = await excelFileToCsv(xlsxFile([
      ['Cod art', 'Des art', 'Costo ARS', 'precio s/IVA ARS', 'Banda toxicológica'],
      ['AG-1', 'Herbicida', 10, 20, 'Clase Ib'],
      ['AG-2', 'Fungicida', 10, 20, 'verde'],
      ['AG-3', 'Coadyuvante', 10, 20, ''],
    ]), 'products');
    expect(rowCount).toBe(3);
    const rows = parseCsv(csv);
    expect(rows.map((r) => r.banda)).toEqual(['Clase Ib', 'verde', '']);
    expect(rows[0]).toMatchObject({ sku: 'AG-1', nombre: 'Herbicida', costo: '10', precio: '20' });
  });

  it('acepta los alias "Banda" y "Clase toxicológica"', async () => {
    for (const header of ['Banda', 'Clase toxicológica']) {
      const { csv } = await excelFileToCsv(xlsxFile([['SKU', 'Nombre', header], ['AG-9', 'X', 'II']]), 'products');
      expect(parseCsv(csv)[0].banda).toBe('II');
    }
  });

  it('sin columna de banda la deja vacía (no cambia la banda al importar)', async () => {
    const { csv } = await excelFileToCsv(xlsxFile([['SKU', 'Nombre'], ['AG-10', 'Sin banda']]), 'products');
    expect(csv.split('\n')[0].split(',')).toContain('banda');
    expect(parseCsv(csv)[0].banda).toBe('');
  });
});

describe('bandas SENASA (espejo del backend)', () => {
  it('tiene las cinco clases con su color', () => {
    expect(TOXIC_BAND_CODES).toEqual(['IA', 'IB', 'II', 'III', 'IV']);
    expect(findToxicBand('II')?.color.toUpperCase()).toBe('#FFD100');
    expect(findToxicBand('IV')?.label).toBe('Clase IV');
    expect(findToxicBand(null)).toBeUndefined();
    expect(findToxicBand('XX')).toBeUndefined();
  });
});
