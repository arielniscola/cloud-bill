import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, Sprout } from 'lucide-react';
import { Card, Button } from '../../components/ui';
import { ToxicBandBadge } from '../../components/shared';
import agroService from '../../services/agro.service';
import { invalidateAgroSettings } from '../../hooks/useAgro';
import { usePermissions } from '../../hooks/usePermissions';
import { TOXIC_BANDS, type ToxicBandCode } from '../../types/agro.types';

/** Módulo agroquímicos: qué bandas SENASA exigen lote y vencimiento al ingresar stock. */
export default function AgroSettingsCard() {
  const { isAdmin } = usePermissions();
  const [selected, setSelected] = useState<ToxicBandCode[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    agroService.getSettings()
      .then((s) => setSelected(s.lotBands))
      .catch(() => toast.error('No se pudo cargar la configuración de agroquímicos'))
      .finally(() => setIsLoading(false));
  }, []);

  const toggle = (code: ToxicBandCode) =>
    setSelected((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await agroService.updateSettings(selected);
      invalidateAgroSettings(res);
      toast.success(
        res.productsUpdated > 0
          ? `Guardado. ${res.productsUpdated} producto(s) pasaron a llevar lotes; su stock actual quedó en el lote S/L`
          : 'Configuración de agroquímicos guardada',
      );
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-start gap-3 mb-6">
        <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center flex-shrink-0">
          <Sprout className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Agroquímicos — bandas toxicológicas</h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Los productos de las bandas marcadas llevan stock por lote: cada ingreso exige número de lote y
            vencimiento. Un lote vencido solo avisa al vender, no bloquea.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="animate-pulse h-40 bg-slate-100 dark:bg-slate-700 rounded-xl" />
      ) : (
        <div className="space-y-2">
          {TOXIC_BANDS.map((b) => (
            <label
              key={b.code}
              className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl cursor-pointer"
            >
              <input
                type="checkbox"
                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                checked={selected.includes(b.code)}
                onChange={() => toggle(b.code)}
                disabled={!isAdmin}
              />
              <ToxicBandBadge band={b.code} />
              <span className="text-sm text-slate-700 dark:text-slate-200">{b.description}</span>
              <span className="ml-auto text-xs text-slate-400">
                {selected.includes(b.code) ? 'Exige lote y vto.' : 'Lote opcional'}
              </span>
            </label>
          ))}
        </div>
      )}

      {isAdmin && (
        <div className="flex justify-end mt-6">
          <Button onClick={handleSave} disabled={isLoading || isSaving}>
            <Save className="w-4 h-4 mr-1.5" />
            {isSaving ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      )}
    </Card>
  );
}
