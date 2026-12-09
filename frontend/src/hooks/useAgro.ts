import { useEffect, useState } from 'react';
import agroService from '../services/agro.service';
import { usePermissions } from './usePermissions';
import type { AgroSettings, ToxicBandCode } from '../types/agro.types';

// La configuración cambia muy poco: se pide una vez por sesión de página y la
// tarjeta de Configuración la refresca al guardar.
let cache: Promise<AgroSettings> | null = null;

export function invalidateAgroSettings(next?: AgroSettings) {
  cache = next ? Promise.resolve(next) : null;
}

/**
 * Módulo agroquímicos. Sin el módulo: `enabled=false` y nada es estricto, así
 * que las pantallas se comportan igual que siempre.
 */
export function useAgro() {
  const { canUseModule } = usePermissions();
  const enabled = canUseModule('agroquimicos');
  const [lotBands, setLotBands] = useState<ToxicBandCode[]>([]);

  useEffect(() => {
    if (!enabled) return;
    if (!cache) cache = agroService.getSettings().catch((e) => { cache = null; throw e; });
    let alive = true;
    cache.then((s) => { if (alive) setLotBands(s.lotBands); }).catch(() => {});
    return () => { alive = false; };
  }, [enabled]);

  /** ¿Esta banda exige lote + vencimiento? */
  const bandRequiresLot = (band: string | null | undefined) =>
    enabled && !!band && lotBands.includes(band as ToxicBandCode);

  return { enabled, lotBands, bandRequiresLot };
}
