/**
 * Bandas toxicológicas SENASA (módulo `agroquimicos`).
 * Espejo de backend/src/shared/constants/toxicBands.ts — mantener iguales.
 */
export const TOXIC_BAND_CODES = ['IA', 'IB', 'II', 'III', 'IV'] as const;
export type ToxicBandCode = (typeof TOXIC_BAND_CODES)[number];

export interface ToxicBand {
  code: ToxicBandCode;
  label: string;
  description: string;
  color: string;
}

export const TOXIC_BANDS: ToxicBand[] = [
  { code: 'IA',  label: 'Clase Ia',  description: 'Producto sumamente peligroso',      color: '#E4002B' },
  { code: 'IB',  label: 'Clase Ib',  description: 'Producto muy peligroso',            color: '#E4002B' },
  { code: 'II',  label: 'Clase II',  description: 'Producto moderadamente peligroso',  color: '#FFD100' },
  { code: 'III', label: 'Clase III', description: 'Producto poco peligroso',           color: '#0033A0' },
  { code: 'IV',  label: 'Clase IV',  description: 'Producto que normalmente no ofrece peligro', color: '#009A44' },
];

export function findToxicBand(code: string | null | undefined): ToxicBand | undefined {
  return code ? TOXIC_BANDS.find((b) => b.code === code) : undefined;
}

export interface AgroSettings {
  bands: ToxicBand[];
  /** Bandas que exigen lote + vencimiento al ingresar stock. */
  lotBands: ToxicBandCode[];
}
