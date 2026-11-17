import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { PageHeader } from '../../components/shared';
import { cashRegistersService } from '../../services';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import type { CashRegisterClose, CashRegisterMovement } from '../../types';

interface Detail {
  close: CashRegisterClose;
  movements: CashRegisterMovement[];
  cashRegister: { id: string; name: string };
}

// Solo se imprime el bloque #close-print (sin menú lateral ni botones).
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #close-print, #close-print * { visibility: visible !important; }
  #close-print { position: absolute; left: 0; top: 0; width: 100%; border: none !important; box-shadow: none !important; background: #fff !important; color: #000 !important; }
  #close-print * { color: #000 !important; }
  #close-print tr { page-break-inside: avoid; }
  @page { size: A4; margin: 12mm; }
}`;

export default function CashRegisterCloseDetailPage() {
  const { id, closeId } = useParams<{ id: string; closeId: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id || !closeId) return;
    setLoading(true);
    cashRegistersService
      .getCloseDetail(id, closeId)
      .then(setDetail)
      .catch(() => toast.error('No se pudo cargar el cierre de caja'))
      .finally(() => setLoading(false));
  }, [id, closeId]);

  if (loading) {
    return (
      <div>
        <PageHeader title="Cierre de caja" backTo={`/cash-registers/${id}`} />
        <p className="text-sm text-gray-500 dark:text-slate-400">Cargando...</p>
      </div>
    );
  }
  if (!detail) {
    return (
      <div>
        <PageHeader title="Cierre de caja" backTo={`/cash-registers/${id}`} />
        <p className="text-sm text-gray-500 dark:text-slate-400">Cierre no encontrado.</p>
      </div>
    );
  }

  const { close, movements, cashRegister } = detail;
  const cancelled = (m: CashRegisterMovement) => m.cashMovement?.status === 'CANCELLED';
  const currencyOf = (m: CashRegisterMovement) => m.currentAccount?.currency ?? 'ARS';

  return (
    <div>
      <style>{PRINT_CSS}</style>
      <PageHeader
        title={`Cierre de caja — ${cashRegister.name}`}
        subtitle={`${close.fromDate ? formatDateTime(close.fromDate) : 'Inicio'} → ${formatDateTime(close.closedAt)}`}
        backTo={`/cash-registers/${id}`}
        actions={
          <Button onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-1.5" />
            Imprimir
          </Button>
        }
      />

      <div id="close-print" className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl p-5">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Cierre de caja — {cashRegister.name}</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Período: {close.fromDate ? formatDateTime(close.fromDate) : 'Inicio'} → {formatDateTime(close.closedAt)}
            {close.user?.name ? ` · Realizado por ${close.user.name}` : ''}
          </p>
          {close.notes && <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Observaciones: {close.notes}</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            ['Movimientos', String(close.movementsCount)],
            ['Ingresos', formatCurrency(close.totalIn)],
            ['Egresos', formatCurrency(close.totalOut)],
            ['Neto', formatCurrency(close.netTotal)],
          ].map(([label, value]) => (
            <div key={label} className="border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2">
              <p className="text-xs text-gray-500 dark:text-slate-400">{label}</p>
              <p className="text-base font-bold tabular-nums text-gray-900 dark:text-white">{value}</p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-gray-500 dark:text-slate-400 border-b border-gray-200 dark:border-slate-700">
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Descripción</th>
                <th className="py-2 pr-3">Comprobante</th>
                <th className="py-2 pr-3">Tipo</th>
                <th className="py-2 text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {movements.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-gray-400">Sin movimientos en este cierre</td></tr>
              )}
              {movements.map((m) => (
                <tr key={`${m.id}-${m.type}`} className="border-b border-gray-100 dark:border-slate-700/60">
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{formatDateTime(m.createdAt)}</td>
                  <td className="py-2 pr-3">
                    {m.currentAccount?.customer?.name && <span className="font-medium">{m.currentAccount.customer.name} · </span>}
                    {m.description}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">{m.invoice?.number ?? m.cashMovement?.number ?? '—'}</td>
                  <td className="py-2 pr-3">{cancelled(m) ? 'Anulado' : m.type === 'CREDIT' ? 'Ingreso' : 'Egreso'}</td>
                  <td className={`py-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                    cancelled(m) ? 'line-through text-gray-400' : m.type === 'CREDIT' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}>
                    {m.type === 'CREDIT' ? '+' : '−'}{formatCurrency(m.amount, currencyOf(m))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
