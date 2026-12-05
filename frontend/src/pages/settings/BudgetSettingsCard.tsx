import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Save, FileText, Building2, Banknote, Receipt } from 'lucide-react';
import { Button, Select } from '../../components/ui';
import { appSettingsService, cashRegistersService } from '../../services';
import type { CashRegister } from '../../types';
import type { DefaultInvoiceType } from '../../types/app-settings.types';

const COMPANY_TAX_OPTIONS = [
  { value: 'RESPONSABLE_INSCRIPTO', label: 'Responsable Inscripto' },
  { value: 'MONOTRIBUTISTA',        label: 'Monotributista' },
  { value: 'EXENTO',                label: 'Exento' },
];

const INVOICE_TYPE_OPTIONS = [
  { value: 'AUTO',      label: 'Automático (según condición fiscal)' },
  { value: 'FACTURA_A', label: 'Factura A' },
  { value: 'FACTURA_B', label: 'Factura B' },
  { value: 'FACTURA_C', label: 'Factura C' },
];

export default function BudgetSettingsCard() {
  const [cashRegisters,            setCashRegisters]            = useState<CashRegister[]>([]);
  const [invoiceCashRegisterId,    setInvoiceCashRegisterId]    = useState<string>('');
  const [companyTaxCondition,      setCompanyTaxCondition]      = useState<string>('RESPONSABLE_INSCRIPTO');
  const [defaultInvoiceType,       setDefaultInvoiceType]       = useState<DefaultInvoiceType>('AUTO');
  const [registerPaymentInvoice,     setRegisterPaymentInvoice]     = useState(false);
  const [registerPaymentOrdenPedido, setRegisterPaymentOrdenPedido] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving,  setIsSaving]  = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [settingsData, crData] = await Promise.all([
          appSettingsService.get(),
          cashRegistersService.getAll(true),
        ]);
        setCashRegisters(crData);
        setInvoiceCashRegisterId(settingsData.defaultInvoiceCashRegisterId ?? '');
        setCompanyTaxCondition(  settingsData.companyTaxCondition          ?? 'RESPONSABLE_INSCRIPTO');
        setDefaultInvoiceType(settingsData.defaultInvoiceType ?? 'AUTO');
        setRegisterPaymentInvoice(!!settingsData.defaultRegisterPaymentInvoice);
        setRegisterPaymentOrdenPedido(!!settingsData.defaultRegisterPaymentOrdenPedido);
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
      await appSettingsService.update({
        defaultInvoiceCashRegisterId: invoiceCashRegisterId || null,
        companyTaxCondition,
        defaultInvoiceType,
        defaultRegisterPaymentInvoice: registerPaymentInvoice,
        defaultRegisterPaymentOrdenPedido: registerPaymentOrdenPedido,
      });
      toast.success('Configuración guardada');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Error al guardar configuración');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5 animate-pulse">
        <div className="h-5 w-48 bg-slate-100 dark:bg-slate-700 rounded mb-4" />
        <div className="space-y-3">
          <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
          <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
        </div>
      </div>
    );
  }

  const cashRegisterOptions = [
    { value: '', label: 'Sin caja predeterminada' },
    ...cashRegisters.map((cr) => ({ value: cr.id, label: cr.name })),
  ];

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Configuración general</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
          Pre-selección de caja al registrar cobros de facturas y condición fiscal de la empresa.
        </p>
      </div>

      <div className="space-y-5">
        {/* Invoice default */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
          <div className="w-8 h-8 rounded-lg bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center flex-shrink-0 mt-0.5">
            <FileText className="w-4 h-4 text-primary-600 dark:text-primary-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Facturas</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-3">
              Caja pre-seleccionada al marcar una factura como pagada.
            </p>
            <Select
              options={cashRegisterOptions}
              value={invoiceCashRegisterId}
              onChange={setInvoiceCashRegisterId}
            />
          </div>
        </div>

        {/* Register payment on create */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
          <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Registrar pago al crear</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-3">
              Si la casilla "Registrar pago al crear" arranca tildada. Se puede destildar en cada comprobante.
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded text-primary-600 border-slate-300 dark:border-slate-600 focus:ring-primary-500 dark:bg-slate-700"
                  checked={registerPaymentInvoice}
                  onChange={(e) => setRegisterPaymentInvoice(e.target.checked)}
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">En facturas de venta</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded text-primary-600 border-slate-300 dark:border-slate-600 focus:ring-primary-500 dark:bg-slate-700"
                  checked={registerPaymentOrdenPedido}
                  onChange={(e) => setRegisterPaymentOrdenPedido(e.target.checked)}
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">En órdenes de pedido</span>
              </label>
            </div>
          </div>
        </div>

        {/* Company tax condition */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Condición fiscal de la empresa</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-3">
              Determina el tipo de comprobante auto-seleccionado al elegir un cliente.
            </p>
            <Select
              options={COMPANY_TAX_OPTIONS}
              value={companyTaxCondition}
              onChange={setCompanyTaxCondition}
            />
          </div>
        </div>

        {/* Default invoice type */}
        <div className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
          <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Receipt className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">Tipo de factura por defecto</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-3">
              Tipo preseleccionado en facturas, presupuestos y al convertir órdenes de pedido.
              En "Automático" se elige según la condición fiscal de la empresa y del cliente. Se puede cambiar en cada comprobante.
            </p>
            <Select
              options={INVOICE_TYPE_OPTIONS}
              value={defaultInvoiceType}
              onChange={(v) => setDefaultInvoiceType(v as DefaultInvoiceType)}
            />
          </div>
        </div>

        <Button onClick={handleSave} isLoading={isSaving} size="sm">
          <Save className="w-3.5 h-3.5 mr-1.5" />
          Guardar
        </Button>
      </div>
    </div>
  );
}
