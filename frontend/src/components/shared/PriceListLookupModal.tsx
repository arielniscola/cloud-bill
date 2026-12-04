import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Search, RefreshCw, Info, DollarSign } from 'lucide-react';
import { Modal } from '../ui';
import Pagination from './Pagination';
import priceListService, { type PriceListRow, type PriceListFilters } from '../../services/price-list.service';
import { useExchangeRate } from '../../hooks/useExchangeRate';
import { formatCurrency } from '../../utils/formatters';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/**
 * Cotización tipeada en formato argentino o "de máquina":
 *  "1.250,50" → 1250.5 · "1.300" → 1300 (punto de miles) · "1300.5" → 1300.5
 */
const parseRate = (raw: string) => {
  const s = raw.replace(/\s/g, '');
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Number(s);
};
const usd = (v: number) => `US$ ${v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Precio de venta (sin IVA) con la cotización elegida. Misma cuenta que
 * "Actualizar con el dólar" de la Lista de precios, pero sin guardar nada:
 *  - con precio de venta en USD → USD × cotización;
 *  - con costo en USD → el precio acompaña al costo (mantiene el margen);
 *  - sin valores en USD → el precio en pesos actual.
 */
function simulatedPrice(r: PriceListRow, rate: number): { price: number; source: 'SALE_USD' | 'COST_USD' | 'ARS' } {
  if (rate > 0 && r.salePriceUSD && r.salePriceUSD > 0) {
    return { price: round2(r.salePriceUSD * rate), source: 'SALE_USD' };
  }
  if (rate > 0 && r.costUSD && r.costUSD > 0 && r.cost > 0) {
    const cost = round2(r.costUSD * rate);
    return { price: round2(r.price * cost / r.cost), source: 'COST_USD' };
  }
  return { price: r.price, source: 'ARS' };
}

/**
 * Lista de precios en modo CONSULTA, para tener a mano mientras se arma una
 * factura u orden de pedido. Cambiar la cotización recalcula en pantalla el
 * precio al público de los productos en dólares; no modifica nada en la base.
 */
export default function PriceListLookupModal({ isOpen, onClose }: Props) {
  const { rate: todayRate, info, refresh } = useExchangeRate();
  const [rateText, setRateText] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [onlyUsd, setOnlyUsd] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [rows, setRows] = useState<PriceListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Al abrir, arranca con el dólar del día (sin pisar uno ya tipeado).
  useEffect(() => {
    if (isOpen && !rateText && todayRate) setRateText(String(todayRate));
  }, [isOpen, todayRate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setLoading(true);
    const filters: PriceListFilters = { search: debounced || undefined, usd: onlyUsd ? 'ANY' : undefined };
    priceListService.list({ ...filters, page, limit, sort: 'name', dir: 'asc' })
      .then((res) => {
        if (!alive) return;
        setRows(res.data);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch(() => { if (alive) { setRows([]); setTotal(0); setTotalPages(1); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [isOpen, debounced, onlyUsd, page, limit]);

  const rate = parseRate(rateText);
  const rateOk = Number.isFinite(rate) && rate > 0;
  const changedRate = rateOk && todayRate !== null && Math.abs(rate - todayRate) >= 0.005;

  const view = useMemo(() => rows.map((r) => {
    const sim = simulatedPrice(r, rateOk ? rate : 0);
    const finalPrice = round2(sim.price * (1 + (r.taxRate || 0) / 100));
    const diff = sim.source !== 'ARS' && r.price > 0 ? ((sim.price - r.price) / r.price) * 100 : null;
    return { r, ...sim, finalPrice, diff };
  }), [rows, rate, rateOk]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Lista de precios (consulta)" size="wide">
      <div className="space-y-3">
        <div className="flex gap-2 rounded-lg bg-sky-50 dark:bg-sky-900/20 px-3 py-2 text-xs text-sky-800 dark:text-sky-300">
          <Info className="w-4 h-4 shrink-0" />
          <p>Solo consulta. La cotización recalcula en pantalla el precio de los productos en dólares; <b>no cambia ningún precio guardado</b>.</p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código o nombre…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <div>
            <label htmlFor="plq-rate" className="block text-xs font-medium text-gray-500 dark:text-slate-400 mb-1">Cotización USD</label>
            <div className="flex items-center gap-1.5">
              <div className="relative">
                <DollarSign className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  id="plq-rate"
                  inputMode="decimal"
                  value={rateText}
                  onChange={(e) => setRateText(e.target.value)}
                  className={clsx(
                    'w-32 pl-7 pr-2 py-2 text-sm text-right font-semibold tabular-nums rounded-lg border bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30',
                    changedRate ? 'border-amber-400' : 'border-gray-200 dark:border-slate-600',
                  )}
                />
              </div>
              {changedRate && todayRate && (
                <button type="button" onClick={() => setRateText(String(todayRate))} className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap">
                  Volver al del día
                </button>
              )}
              <button type="button" onClick={() => refresh()} title="Volver a consultar la cotización" className="p-1 text-gray-400 hover:text-gray-600">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-slate-300 pb-2 cursor-pointer">
            <input type="checkbox" checked={onlyUsd} onChange={(e) => { setOnlyUsd(e.target.checked); setPage(1); }}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
            Solo productos en USD
          </label>
        </div>
        {info && (
          <p className="text-[11px] text-gray-400 dark:text-slate-500 -mt-1">
            Dólar del día: {todayRate ? `$${todayRate.toLocaleString('es-AR')}` : '—'} · {info.source}{info.stale ? ' · última conocida' : ''}
            {changedRate && <span className="text-amber-600 dark:text-amber-400"> · simulando con ${rate.toLocaleString('es-AR')}</span>}
          </p>
        )}

        <div className="border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div className="max-h-[65vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 dark:bg-slate-800 text-xs uppercase tracking-wider text-gray-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Código</th>
                  <th className="px-3 py-2 text-left font-semibold">Producto</th>
                  <th className="px-3 py-2 text-right font-semibold">USD</th>
                  <th className="px-3 py-2 text-right font-semibold">Precio s/IVA</th>
                  <th className="px-3 py-2 text-right font-semibold">IVA</th>
                  <th className="px-3 py-2 text-right font-semibold">Precio al público</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                {loading && rows.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-10 text-center text-gray-400">Cargando…</td></tr>
                ) : view.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-10 text-center text-gray-400">Sin productos</td></tr>
                ) : view.map(({ r, price, source, finalPrice, diff }) => (
                  <tr key={r.id} className={clsx('hover:bg-gray-50/70 dark:hover:bg-slate-700/40', loading && 'opacity-60')}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">{r.sku}</td>
                    <td className="px-3 py-2 text-gray-900 dark:text-white">
                      {r.name}
                      {!r.isActive && <span className="ml-1.5 text-[10px] font-semibold text-gray-400">INACTIVO</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-xs whitespace-nowrap">
                      {source === 'SALE_USD' ? (
                        <span className="text-emerald-700 dark:text-emerald-400" title="Precio de venta en dólares">{usd(r.salePriceUSD!)}</span>
                      ) : source === 'COST_USD' ? (
                        <span className="text-indigo-700 dark:text-indigo-400" title="Costo en dólares: el precio acompaña al costo">costo {usd(r.costUSD!)}</span>
                      ) : <span className="text-gray-300 dark:text-slate-600">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-gray-700 dark:text-slate-300">
                      {formatCurrency(price, 'ARS')}
                      {diff !== null && Math.abs(diff) >= 0.05 && (
                        <span className={clsx('block text-[10px]', diff > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400')}
                          title={`Precio guardado: ${formatCurrency(r.price, 'ARS')}`}>
                          {diff > 0 ? '+' : ''}{diff.toFixed(1)}% vs guardado
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-xs text-gray-500 dark:text-slate-400">{r.taxRate}%</td>
                    <td className="px-3 py-2 text-right tabular-nums font-bold text-gray-900 dark:text-white whitespace-nowrap">{formatCurrency(finalPrice, 'ARS')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {total > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={(l) => { setLimit(l); setPage(1); }}
          />
        )}
      </div>
    </Modal>
  );
}
