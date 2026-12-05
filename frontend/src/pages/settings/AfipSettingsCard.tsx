import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle, XCircle, Save, Wifi, WifiOff, Info } from 'lucide-react';
import { Card, Button, Input, Select } from '../../components/ui';
import { afipService } from '../../services';
import type { AfipConfigSummary, AfipConfigDTO } from '../../types';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { TAX_CONDITION_OPTIONS } from '../../utils/constants';

/** Normalize legacy display labels (e.g. "Responsable Inscripto") to canonical keys. */
const TAX_LABEL_TO_KEY: Record<string, string> = {
  'Responsable Inscripto': 'RESPONSABLE_INSCRIPTO',
  'Monotributista':         'MONOTRIBUTISTA',
  'Exento':                 'EXENTO',
  'Consumidor Final':       'CONSUMIDOR_FINAL',
};
function normalizeTaxCondition(value: string | null | undefined): string {
  if (!value) return 'RESPONSABLE_INSCRIPTO';
  return TAX_LABEL_TO_KEY[value] ?? value;
}

export default function AfipSettingsCard() {
  const { isInternetOnline } = useOnlineStatus();
  const [config, setConfig] = useState<AfipConfigSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [form, setForm] = useState<AfipConfigDTO>({
    cuit: '',
    salePoint: 1,
    businessName: '',
    businessAddress: '',
    taxCondition: 'RESPONSABLE_INSCRIPTO',
    activityStartDate: '',
    grossIncome: '',
    consumerDefensePhone: '',
    cert: '',
    privateKey: '',
    isProduction: false,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const data = await afipService.getConfig();
        if (data) {
          setConfig(data);
          setForm((f) => ({
            ...f,
            cuit: data.cuit,
            salePoint: data.salePoint,
            businessName: data.businessName ?? '',
            businessAddress: data.businessAddress ?? '',
            taxCondition: normalizeTaxCondition(data.taxCondition),
            activityStartDate: data.activityStartDate ? data.activityStartDate.slice(0, 10) : '',
            grossIncome: data.grossIncome ?? '',
            consumerDefensePhone: data.consumerDefensePhone ?? '',
            isProduction: data.isProduction,
          }));
        }
      } catch {
        // No config yet
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async () => {
    const certRequired = !config?.hasCert && !form.cert;
    const keyRequired  = !config?.hasKey  && !form.privateKey;
    if (!form.cuit || certRequired || keyRequired) {
      toast.error('CUIT, certificado y clave privada son requeridos');
      return;
    }
    setIsSaving(true);
    try {
      const saved = await afipService.saveConfig(form);
      setConfig(saved);
      // Clear sensitive fields from form after save
      setForm((f) => ({ ...f, cert: '', privateKey: '' }));
      toast.success('Configuración AFIP guardada');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al guardar configuración');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    setIsTesting(true);
    try {
      const result = await afipService.testConnection();
      if (result.ok) {
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al conectar con ARCA');
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <p className="text-sm text-slate-500">Cargando configuración AFIP...</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Configuración ARCA (AFIP)</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Configuración para emisión de facturas electrónicas
          </p>
        </div>
        {config && (
          <div className="flex flex-wrap items-center gap-2">
            {config.hasCert && config.hasKey ? (
              <span className="flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-1 rounded-full">
                <CheckCircle className="w-3 h-3" />
                Certificados cargados
              </span>
            ) : (
              <span className="flex items-center gap-1 text-xs text-red-700 bg-red-50 px-2 py-1 rounded-full">
                <XCircle className="w-3 h-3" />
                Sin certificados
              </span>
            )}
            <span
              className={`text-xs px-2 py-1 rounded-full ${
                config.isProduction
                  ? 'bg-red-100 text-red-700'
                  : 'bg-yellow-100 text-yellow-700'
              }`}
            >
              {config.isProduction ? 'Producción' : 'Homologación'}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Razón Social"
            placeholder="Mi Empresa S.A."
            value={form.businessName ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
          />
          <Input
            label="Domicilio Comercial"
            placeholder="Av. Corrientes 1234, CABA"
            value={form.businessAddress ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, businessAddress: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Condición frente al IVA"
            options={TAX_CONDITION_OPTIONS}
            value={form.taxCondition ?? 'RESPONSABLE_INSCRIPTO'}
            onChange={(v) => setForm((f) => ({ ...f, taxCondition: v }))}
          />
          <Input
            label="Inicio de Actividades"
            type="date"
            value={form.activityStartDate ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, activityStartDate: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="CUIT (sin guiones)"
            placeholder="20123456789"
            value={form.cuit}
            onChange={(e) => setForm((f) => ({ ...f, cuit: e.target.value }))}
          />
          <Input
            label="Ingresos Brutos"
            placeholder="0371696"
            value={form.grossIncome ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, grossIncome: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Defensa del Consumidor (teléfono)"
            placeholder="Defensa del consumidor mza 0800-222-6678"
            value={form.consumerDefensePhone ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, consumerDefensePhone: e.target.value }))}
          />
        </div>

        <div className="flex items-start gap-2.5 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <Info className="w-4 h-4 text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" />
          <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
            <span className="font-semibold">Punto de venta:</span> al emitir una factura, el sistema usa el PdV asignado al usuario logueado.
            Configurá los puntos de venta y asignalos a cada usuario en la card <span className="font-semibold">Puntos de venta</span> (a la derecha o abajo).
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Certificado (.crt) — pegue el contenido completo
          </label>
          <textarea
            className="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm font-mono bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            rows={5}
            placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----"
            value={form.cert}
            onChange={(e) => setForm((f) => ({ ...f, cert: e.target.value }))}
          />
          {config?.hasCert && !form.cert && (
            <p className="text-xs text-green-600 mt-1">
              ✓ Certificado guardado. Deje vacío para mantener el actual.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Clave Privada (.key) — pegue el contenido completo
          </label>
          <textarea
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            rows={5}
            placeholder="-----BEGIN RSA PRIVATE KEY-----&#10;...&#10;-----END RSA PRIVATE KEY-----"
            value={form.privateKey}
            onChange={(e) => setForm((f) => ({ ...f, privateKey: e.target.value }))}
          />
          {config?.hasKey && !form.privateKey && (
            <p className="text-xs text-green-600 mt-1">
              ✓ Clave guardada. Deje vacía para mantener la actual.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 text-primary-600 border-slate-300 rounded"
              checked={form.isProduction}
              onChange={(e) => setForm((f) => ({ ...f, isProduction: e.target.checked }))}
            />
            <span className="text-sm text-slate-700">Usar entorno de producción</span>
          </label>
          <span className="text-xs text-slate-400">
            (Sin tilde = homologación / testing)
          </span>
        </div>

        <div className="flex gap-3 pt-2">
          <Button onClick={handleSave} isLoading={isSaving}>
            <Save className="w-4 h-4 mr-2" />
            Guardar configuración
          </Button>
          {config && (
            <span title={!isInternetOnline ? 'Sin conexión a internet' : undefined}>
              <Button variant="outline" onClick={handleTest} isLoading={isTesting} disabled={!isInternetOnline}>
                {isInternetOnline
                  ? <Wifi className="w-4 h-4 mr-2" />
                  : <WifiOff className="w-4 h-4 mr-2" />
                }
                Test conexión ARCA
              </Button>
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
