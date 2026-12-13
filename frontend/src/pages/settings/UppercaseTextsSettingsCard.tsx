import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import { Button } from '../../components/ui';
import { appSettingsService } from '../../services';
import { applyUppercaseTextsClass } from '../../utils/uppercaseTexts';

export default function UppercaseTextsSettingsCard() {
  const [enabled, setEnabled] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const settings = await appSettingsService.get();
        setEnabled(Boolean(settings.uppercaseTexts));
        setSaved(Boolean(settings.uppercaseTexts));
      } catch {
        // ignore
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const settings = await appSettingsService.update({ uppercaseTexts: enabled });
      const now = Boolean(settings.uppercaseTexts);
      setSaved(now);
      applyUppercaseTextsClass(now);
      if (settings.uppercasedRows !== undefined) {
        toast.success(`Configuración guardada. Se pasaron a mayúscula ${settings.uppercasedRows} registros existentes.`);
      } else {
        toast.success('Configuración guardada');
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5 animate-pulse">
        <div className="h-5 w-48 bg-slate-100 dark:bg-slate-700 rounded mb-4" />
        <div className="h-16 bg-slate-100 dark:bg-slate-700 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Textos en mayúscula</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
          Productos, variantes, rubros, categorías, marcas, depósitos, domicilios, comprador de
          Consumidor Final, descripción de líneas, cajas, cuentas bancarias, tarjetas, bancos,
          provincias y localidades se guardan en mayúscula. Observaciones, notas y detalles quedan
          como se escriban. El nombre de clientes y proveedores va siempre en mayúscula.
        </p>
      </div>

      <div className="space-y-5">
        <label className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-xl cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-primary-600 focus:ring-primary-500"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Guardar textos en mayúscula</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Rige para las altas, ediciones e importaciones.
            </p>
          </div>
        </label>

        {enabled && !saved && (
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
            Al guardar también se pasan a mayúscula los datos ya cargados. Desactivar la opción
            después no los vuelve a minúscula.
          </p>
        )}

        <Button onClick={handleSave} isLoading={isSaving} size="sm">
          <Save className="w-3.5 h-3.5 mr-1.5" />
          Guardar
        </Button>
      </div>
    </div>
  );
}
