import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileDown, ChevronLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card } from '../../components/ui';
import { PageHeader } from '../../components/shared';
import { reportsService, type CcMovementRow, type CcMovementsTotal } from '../../services/reports.service';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { exportToExcel } from '../../utils/excelExport';

const KIND_LABELS: Record<string, string> = {
  FC: 'Factura', NC: 'Nota de crédito', ND: 'Nota de débito', RECIBO: 'Recibo', OP: 'Orden de pago',
  PURCHASE: 'Compra', BUDGET: 'Presupuesto', ORDEN_PEDIDO: 'Orden de pedido', NOTE: 'Nota interna',
  RETENTION: 'Retención', ADJUSTMENT: 'Ajuste', OTHER: 'Otro',
};

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

type EntityFilter = '' | 'CUSTOMERS' | 'SUPPLIERS';
type TypeFilter = '' | 'DEBIT' | 'CREDIT';

const inputClass = 'h-10 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-gray-800 dark:text-slate-200 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500';

export default function CcMovementsReportPage() {
  const navigate = useNavigate();
  const [dateFrom, setDateFrom] = useState(today());
  const [dateTo, setDateTo] = useState(today());
  const [entity, setEntity] = useState<EntityFilter>('');
  const [type, setType] = useState<TypeFilter>('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<CcMovementRow[]>([]);
  const [totals, setTotals] = useState<CcMovementsTotal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!dateFrom || !dateTo) return;
    setLoading(true);
    reportsService.ccMovements({ dateFrom, dateTo, entity: entity || undefined, type: type || undefined })
      .then((res) => { setRows(res.data); setTotals(res.totals); })
      .catch(() => toast.error('Error al generar el reporte'))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo, entity, type]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.entityName.toLowerCase().includes(q) ||
      (r.docNumber ?? '').toLowerCase().includes(q) ||
      (r.description ?? '').toLowerCase().includes(q));
  }, [rows, search]);

  // Débito = aumenta la deuda de la cuenta; crédito = la baja (cobro / pago / NC).
  const handleExport = () => {
    exportToExcel(
      `movimientos_cc_${dateFrom}${dateTo !== dateFrom ? `_${dateTo}` : ''}`,
      'Movimientos CC',
      [
        { header: 'Fecha', key: 'createdAt', width: 18 },
        { header: 'Cuenta', key: 'entityLabel', width: 12 },
        { header: 'Nombre', key: 'entityName', width: 30 },
        { header: 'Concepto', key: 'kindLabel', width: 18 },
        { header: 'Comprobante', key: 'docNumber', width: 20 },
        { header: 'Descripción', key: 'description', width: 40 },
        { header: 'Moneda', key: 'currency', width: 8 },
        { header: 'Débito', key: 'debit', width: 14, format: 'currency' },
        { header: 'Crédito', key: 'credit', width: 14, format: 'currency' },
        { header: 'Saldo', key: 'balance', width: 14, format: 'currency' },
      ],
      visible.map((r) => ({
        createdAt: formatDateTime(r.createdAt),
        entityLabel: r.entityType === 'CUSTOMER' ? 'Cliente' : 'Proveedor',
        entityName: r.entityName,
        kindLabel: KIND_LABELS[r.kind] ?? r.kind,
        docNumber: r.docNumber ?? '',
        description: r.description ?? '',
        currency: r.currency,
        debit: r.type === 'DEBIT' ? r.amount : 0,
        credit: r.type === 'CREDIT' ? r.amount : 0,
        balance: r.balance,
      })),
    );
  };

  return (
    <div>
      <PageHeader
        title="Movimientos de cuenta corriente"
        subtitle="Todo lo que se movió en las cuentas de clientes y proveedores en el día o rango elegido"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/reports')}>
              <ChevronLeft className="w-4 h-4 mr-1" /> Reportes
            </Button>
            {visible.length > 0 && (
              <Button variant="outline" onClick={handleExport}>
                <FileDown className="w-4 h-4 mr-2" /> Exportar Excel
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="text-xs text-gray-500 dark:text-slate-400 flex flex-col gap-1">Desde
          <input type="date" value={dateFrom} max={dateTo} onChange={(e) => { setDateFrom(e.target.value); if (e.target.value > dateTo) setDateTo(e.target.value); }} className={inputClass} />
        </label>
        <label className="text-xs text-gray-500 dark:text-slate-400 flex flex-col gap-1">Hasta
          <input type="date" value={dateTo} min={dateFrom} onChange={(e) => setDateTo(e.target.value)} className={inputClass} />
        </label>
        <label className="text-xs text-gray-500 dark:text-slate-400 flex flex-col gap-1">Cuentas
          <select value={entity} onChange={(e) => setEntity(e.target.value as EntityFilter)} className={inputClass}>
            <option value="">Clientes y proveedores</option>
            <option value="CUSTOMERS">Solo clientes</option>
            <option value="SUPPLIERS">Solo proveedores</option>
          </select>
        </label>
        <label className="text-xs text-gray-500 dark:text-slate-400 flex flex-col gap-1">Tipo
          <select value={type} onChange={(e) => setType(e.target.value as TypeFilter)} className={inputClass}>
            <option value="">Débitos y créditos</option>
            <option value="DEBIT">Solo débitos</option>
            <option value="CREDIT">Solo créditos</option>
          </select>
        </label>
        <label className="text-xs text-gray-500 dark:text-slate-400 flex flex-col gap-1 flex-1 min-w-[180px]">Buscar
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre, comprobante o descripción" className={inputClass} />
        </label>
      </div>

      {!loading && totals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
          {totals.map((t) => (
            <Card key={`${t.entityType}-${t.currency}`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-slate-500">
                {t.entityType === 'CUSTOMER' ? 'Clientes' : 'Proveedores'} · {t.currency} · {t.count} mov.
              </p>
              <p className="text-sm mt-2 flex justify-between"><span className="text-gray-500 dark:text-slate-400">Débitos</span><span className="tabular-nums font-semibold text-gray-900 dark:text-white">{formatCurrency(t.debit, t.currency)}</span></p>
              <p className="text-sm flex justify-between"><span className="text-gray-500 dark:text-slate-400">Créditos</span><span className="tabular-nums font-semibold text-gray-900 dark:text-white">{formatCurrency(t.credit, t.currency)}</span></p>
              <p className="text-sm flex justify-between border-t border-gray-100 dark:border-slate-700 mt-1 pt-1"><span className="text-gray-500 dark:text-slate-400">Neto (déb − créd)</span><span className="tabular-nums font-bold text-gray-900 dark:text-white">{formatCurrency(t.debit - t.credit, t.currency)}</span></p>
            </Card>
          ))}
        </div>
      )}

      <Card padding="none">
        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => <div key={i} className="h-10 bg-gray-100 dark:bg-slate-700 rounded-lg" />)}
          </div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-gray-400 dark:text-slate-500 py-10">Sin movimientos en el período</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 dark:bg-slate-700/50 border-b border-gray-100 dark:border-slate-700">
                <tr>
                  {['Fecha', 'Cuenta', 'Concepto', 'Comprobante', 'Descripción'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                  {['Débito', 'Crédito', 'Saldo'].map((h) => (
                    <th key={h} className="px-4 py-3 text-right text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-slate-700/50">
                {visible.map((r) => (
                  <tr key={`${r.entityType}-${r.id}`} className="hover:bg-gray-50 dark:hover:bg-slate-700/20">
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-600 dark:text-slate-300">{formatDateTime(r.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => navigate(r.entityType === 'CUSTOMER' ? `/current-accounts?customerId=${r.entityId}` : `/supplier-accounts/${r.entityId}`)}
                        className="font-medium text-gray-900 dark:text-white hover:text-indigo-600 text-left"
                      >
                        {r.entityName}
                      </button>
                      <span className="ml-2 text-[10px] uppercase text-gray-400 dark:text-slate-500">{r.entityType === 'CUSTOMER' ? 'Cliente' : 'Proveedor'}</span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-600 dark:text-slate-300">{KIND_LABELS[r.kind] ?? r.kind}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-gray-600 dark:text-slate-300">{r.docNumber ?? '—'}</td>
                    <td className="px-4 py-2.5 text-gray-500 dark:text-slate-400 max-w-[320px] truncate" title={r.description ?? ''}>{r.description ?? ''}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">{r.type === 'DEBIT' ? formatCurrency(r.amount, r.currency) : ''}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400">{r.type === 'CREDIT' ? formatCurrency(r.amount, r.currency) : ''}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-500 dark:text-slate-400">{formatCurrency(r.balance, r.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
