/**
 * Bandas toxicológicas de SENASA para fitosanitarios (módulo `agroquimicos`).
 * Son fijas: el código va en `products.toxicBand`. Qué bandas exigen lote y
 * vencimiento lo decide cada empresa (`app_settings.agroLotBands`).
 *
 * Copia en frontend/src/types/agro.types.ts — mantener las dos iguales.
 */

export const TOXIC_BAND_CODES = ['IA', 'IB', 'II', 'III', 'IV'] as const;

export type ToxicBandCode = (typeof TOXIC_BAND_CODES)[number];

export interface ToxicBand {
  code: ToxicBandCode;
  label: string;        // clase, como figura en el marbete
  description: string;  // leyenda de la banda
  color: string;        // color de la banda (hex)
}

export const TOXIC_BANDS: ToxicBand[] = [
  { code: 'IA',  label: 'Clase Ia',  description: 'Producto sumamente peligroso',      color: '#E4002B' },
  { code: 'IB',  label: 'Clase Ib',  description: 'Producto muy peligroso',            color: '#E4002B' },
  { code: 'II',  label: 'Clase II',  description: 'Producto moderadamente peligroso',  color: '#FFD100' },
  { code: 'III', label: 'Clase III', description: 'Producto poco peligroso',           color: '#0033A0' },
  { code: 'IV',  label: 'Clase IV',  description: 'Producto que normalmente no ofrece peligro', color: '#009A44' },
];

/** Si la empresa nunca configuró nada, todas las bandas exigen lote y vencimiento. */
export const DEFAULT_AGRO_LOT_BANDS: ToxicBandCode[] = [...TOXIC_BAND_CODES];

export function isToxicBandCode(v: unknown): v is ToxicBandCode {
  return typeof v === 'string' && (TOXIC_BAND_CODES as readonly string[]).includes(v);
}

/** Valor crudo de `app_settings.agroLotBands` (CSV; null = por defecto) → códigos. */
export function parseAgroLotBands(raw: string | null | undefined): ToxicBandCode[] {
  if (raw == null) return DEFAULT_AGRO_LOT_BANDS;
  return raw.split(',').map((s) => s.trim()).filter(isToxicBandCode);
}

export function toxicBandLabel(code: string): string {
  return TOXIC_BANDS.find((b) => b.code === code)?.label ?? code;
}

/**
 * Banda escrita a mano (importación desde Excel/CSV) → código.
 * Acepta "Ia", "1a", "Clase Ib", "II", "2", romanos o arábigos, y los colores
 * que no son ambiguos (amarillo, azul, verde; "rojo" puede ser Ia o Ib).
 * - `undefined`: celda vacía o "-" → no tocar la banda del producto.
 * - `null`: "sin banda", "ninguna", "no" → quitarla.
 * - `'INVALID'`: no se reconoce.
 */
export function parseToxicBandInput(raw: string | null | undefined): ToxicBandCode | null | undefined | 'INVALID' {
  const s = String(raw ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/^(CLASE|BANDA)\s*/, '').replace(/[\s.\-_]/g, '');
  if (!s) return undefined;
  if (['SIN', 'SINBANDA', 'NINGUNA', 'NO', 'NA'].includes(s)) return null;
  const map: Record<string, ToxicBandCode> = {
    IA: 'IA', '1A': 'IA', IB: 'IB', '1B': 'IB',
    II: 'II', '2': 'II', AMARILLO: 'II', AMARILLA: 'II',
    III: 'III', '3': 'III', AZUL: 'III',
    IV: 'IV', '4': 'IV', VERDE: 'IV',
  };
  return map[s] ?? 'INVALID';
}
