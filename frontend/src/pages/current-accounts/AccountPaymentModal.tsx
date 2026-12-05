import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Modal, Input } from '../../components/ui';
import BancoSelect from '../../components/shared/BancoSelect';
import ChequeNumberInput from '../../components/shared/ChequeNumberInput';
import { useBancos, findBancoByName } from '../../components/shared/bancosCatalog';
import { currentAccountsService } from '../../services';
import { formatCurrency } from '../../utils/formatters';
import type { CashRegister } from '../../types';
import type { BankAccount } from '../../types/bank.types';
import type { RegisterPaymentDTO } from '../../types/current-account.types';

type Method = NonNullable<RegisterPaymentDTO['paymentMethod']>;
type Currency = 'ARS' | 'USD';

const METHODS: { value: Method; label: string }[] = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'BANK_TRANSFER', label: 'Transferencia' },
  { value: 'CHECK', label: 'Cheque' },
  { value: 'CARD', label: 'Tarjeta' },
  { value: 'MERCADO_PAGO', label: 'Mercado Pago' },
];

interface Line {
  key: number;
  method: Method;
  amount: string;
  cashRegisterId: string;
  bankAccountId: string;
  reference: string;
  bank: string | null;
  checkDueDate: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  defaultCurrency: Currency;
  cashRegisters: CashRegister[];
  bankAccounts: BankAccount[];
  /** Se llama cuando se registró al menos un pago, para refrescar la cuenta. */
  onDone: () => void;
}

const selectClass = 'w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white';

/**
 * Pago a cuenta del cliente con uno o varios medios de pago (como la orden de
 * pago de proveedores). Cada línea genera su propio recibo sin factura.
 */
export default function AccountPaymentModal({
  isOpen, onClose, customerId, defaultCurrency, cashRegisters, bankAccounts, onDone,
}: Props) {
  const bancos = useBancos();
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);

  const newLine = (): Line => ({
    key: Date.now() + Math.random(),
    method: 'CASH',
    amount: '',
    cashRegisterId: cashRegisters[0]?.id ?? '',
    bankAccountId: bankAccounts[0]?.id ?? '',
    reference: '',
    bank: null,
    checkDueDate: '',
  });

  // Al abrir: una línea en efectivo.
  useEffect(() => {
    if (!isOpen) return;
    setCurrency(defaultCurrency);
    setDescription('');
    setLines([newLine()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Las cajas / cuentas llegan después de abrir: completa las líneas que quedaron vacías.
  useEffect(() => {
    setLines((prev) => prev.map((l) => ({
      ...l,
      cashRegisterId: l.cashRegisterId || cashRegisters[0]?.id || '',
      bankAccountId: l.bankAccountId || bankAccounts[0]?.id || '',
    })));
  }, [cashRegisters, bankAccounts]);

  const total = useMemo(() => lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0), [lines]);

  const update = (key: number, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = lines.filter((l) => (parseFloat(l.amount) || 0) > 0);
    if (valid.length === 0) { toast.error('Ingresá al menos un importe mayor a 0'); return; }
    for (const l of valid) {
      const usesCaja = l.method === 'CASH' || l.method === 'CARD';
      if (usesCaja && !l.cashRegisterId) { toast.error('Elegí la caja destino'); return; }
      if (l.method === 'BANK_TRANSFER' && !l.bankAccountId) { toast.error('Elegí la cuenta bancaria destino'); return; }
    }

    setSaving(true);
    let done = 0;
    let remaining = lines;
    try {
      for (const l of valid) {
        const usesCaja = l.method === 'CASH' || l.method === 'CARD';
        await currentAccountsService.registerPayment(customerId, {
          amount: parseFloat(l.amount),
          description: description.trim() || undefined,
          currency,
          paymentMethod: l.method,
          cashRegisterId: usesCaja ? l.cashRegisterId : null,
          bankAccountId: l.method === 'BANK_TRANSFER' ? l.bankAccountId : null,
          reference: l.method === 'CASH' ? null : (l.reference || null),
          bank: l.method === 'CHECK' || l.method === 'BANK_TRANSFER' ? (l.bank || null) : null,
          checkDueDate: l.method === 'CHECK' ? (l.checkDueDate || null) : null,
        });
        done += 1;
        remaining = remaining.filter((r) => r.key !== l.key);
      }
      toast.success(done === 1 ? 'Pago a cuenta registrado' : `${done} pagos a cuenta registrados`);
      onDone();
      onClose();
    } catch (err: unknown) {
      const er = err as { response?: { data?: { message?: string } } };
      toast.error(er.response?.data?.message || 'Error al registrar pago');
      if (done > 0) {
        // Los ya registrados no se repiten: quedan en pantalla solo los pendientes.
        setLines(remaining);
        toast(`Se registraron ${done} de ${valid.length} pagos. Revisá el que falló y reintentá.`, { icon: '⚠️' });
        onDone();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Registrar pago a cuenta">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Moneda</label>
          <div className="flex gap-2">
            {(['ARS', 'USD'] as Currency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrency(cur)}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-all duration-150 ${
                  currency === cur
                    ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-400'
                    : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-500'
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {lines.map((l, idx) => {
            const banco = findBancoByName(bancos, l.bank);
            return (
              <div key={l.key} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Medio de pago</label>
                    <select className={selectClass} value={l.method} onChange={(e) => update(l.key, { method: e.target.value as Method })}>
                      {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </div>
                  <div className="w-40">
                    <Input
                      label="Importe *"
                      type="number" step="0.01" min="0" placeholder="0.00"
                      value={l.amount}
                      onChange={(e) => update(l.key, { amount: e.target.value })}
                    />
                  </div>
                  {lines.length > 1 && (
                    <button type="button" aria-label="Quitar medio de pago"
                      onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                      className="h-10 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {(l.method === 'CASH' || l.method === 'CARD') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Caja destino</label>
                    <select className={selectClass} value={l.cashRegisterId} onChange={(e) => update(l.key, { cashRegisterId: e.target.value })}>
                      {cashRegisters.length === 0 && <option value="">Sin cajas activas</option>}
                      {cashRegisters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}

                {l.method === 'BANK_TRANSFER' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Cuenta bancaria destino</label>
                      <select className={selectClass} value={l.bankAccountId} onChange={(e) => update(l.key, { bankAccountId: e.target.value })}>
                        {bankAccounts.length === 0 && <option value="">Sin cuentas activas</option>}
                        {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.bank}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="N° de referencia" placeholder="Opcional" value={l.reference} onChange={(e) => update(l.key, { reference: e.target.value })} />
                      <BancoSelect label="Banco origen" placeholder="Opcional" value={l.bank} onChange={(v) => update(l.key, { bank: v })} />
                    </div>
                  </div>
                )}

                {l.method === 'MERCADO_PAGO' && (
                  <Input label="N° de referencia" placeholder="Opcional" value={l.reference} onChange={(e) => update(l.key, { reference: e.target.value })} />
                )}

                {l.method === 'CARD' && (
                  <Input label="N° de referencia / cupón" placeholder="Opcional" value={l.reference} onChange={(e) => update(l.key, { reference: e.target.value })} />
                )}

                {l.method === 'CHECK' && (
                  <div className="space-y-3">
                    <BancoSelect label="Banco emisor" value={l.bank} onChange={(v) => update(l.key, { bank: v })} />
                    <ChequeNumberInput
                      value={l.reference}
                      onChange={(v) => update(l.key, { reference: v })}
                      bancoCode={banco?.code}
                      sucursal={banco?.sucursal}
                    />
                    <Input label="Fecha de vencimiento" type="date" value={l.checkDueDate} onChange={(e) => update(l.key, { checkDueDate: e.target.value })} />
                  </div>
                )}

                {lines.length > 1 && <p className="text-[11px] uppercase tracking-wide text-slate-400">Medio {idx + 1}</p>}
              </div>
            );
          })}

          <button type="button" onClick={() => setLines((prev) => [...prev, newLine()])}
            className="flex items-center gap-1.5 text-sm text-primary-600 dark:text-primary-400 hover:underline">
            <Plus className="w-4 h-4" /> Agregar otro medio de pago
          </button>
        </div>

        <Input label="Descripción" placeholder="Ej: Adelanto, seña…" value={description} onChange={(e) => setDescription(e.target.value)} />

        <div className="flex items-center justify-between text-sm border-t border-slate-100 dark:border-slate-700 pt-3">
          <span className="text-slate-500 dark:text-slate-400">Total a acreditar</span>
          <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">{formatCurrency(total, currency)}</span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Se emite un recibo sin factura por cada medio de pago. Queda como saldo a favor del cliente y se aplica
          a sus facturas al cobrarlas con "Saldo a favor".
        </p>

        <div className="flex gap-3 pt-2">
          <Button type="submit" isLoading={saving}>Registrar pago</Button>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  );
}
