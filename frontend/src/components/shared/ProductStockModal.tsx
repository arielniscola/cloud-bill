import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { AlertTriangle, ExternalLink, Package, RefreshCw } from 'lucide-react';
import { Button, Modal } from '../ui';
import { productsService } from '../../services';
import type { ProductStockBreakdown } from '../../types';
import { formatDate, formatNumber } from '../../utils/formatters';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  productId: string | null;
  variantId?: string | null;
  /** Nombre de la variante de la fila, si tiene. */
  variantName?: string | null;
  /** Depósito del comprobante ('' / null = el por defecto). */
  warehouseId?: string | null;
  /** Cantidad pedida en la línea. */
  requestedQty?: number;
}

const qty = (n: number) => formatNumber(n, Number.isInteger(n) ? 0 : 2);

const KIND_LABEL: Record<ProductStockBreakdown['reservations'][number]['kind'], string> = {
  INVOICE: 'Factura',
  ORDEN_PEDIDO: 'Orden de pedido',
};

/**
 * Existencias del producto de una línea de factura / orden de pedido: stock,
 * reservado y disponible por depósito, y qué comprobantes tienen reservado.
 * Solo lectura.
 */
export default function ProductStockModal({ isOpen, onClose, productId, variantId = null, variantName, warehouseId, requestedQty = 0 }: Props) {
  const [data, setData] = useState<ProductStockBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isOpen || !productId) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    // Lo mismo que descuenta la línea: su variante, o el stock sin variante.
    productsService.getStockBreakdown(productId, variantId ?? 'none')
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) { setError(true); setData(null); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, productId, variantId, reloadKey]);

  const docWarehouseId = warehouseId || data?.defaultWarehouseId || null;
  const docWarehouse = data?.warehouses.find((w) => w.warehouseId === docWarehouseId) ?? null;
  const docAvailable = docWarehouse?.available ?? 0;
  const afterSale = docAvailable - requestedQty;
  const totalAvailable = data?.totals.available ?? 0;
  const maxQty = Math.max(1, ...(data?.warehouses.map((w) => w.quantity) ?? [0]));
  const otherWithStock = data?.warehouses.filter((w) => w.warehouseId !== docWarehouseId && w.available >= requestedQty && w.available > 0) ?? [];

  const tone = totalAvailable <= 0 ? 'bad' : afterSale < 0 ? 'warn' : 'ok';
  const toneCls = {
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    warn: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    bad: 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300',
  }[tone];

  let alert: string | null = null;
  if (data && totalAvailable <= 0) {
    alert = data.totals.quantity > 0
      ? `Sin stock disponible: lo que hay está todo reservado.${requestedQty > 0 ? ` Si vendés igual, el stock de ${docWarehouse?.warehouseName ?? 'el depósito'} queda en negativo.` : ''}`
      : 'No hay stock de este producto en ningún depósito.';
  } else if (data && afterSale < 0) {
    alert = `En ${docWarehouse?.warehouseName ?? 'el depósito del comprobante'} hay ${qty(docAvailable)} disponibles y la línea pide ${qty(requestedQty)}. Faltan ${qty(-afterSale)}`
      + (otherWithStock.length
        ? `: ${otherWithStock.map((w) => w.warehouseName).join(', ')} ${otherWithStock.length === 1 ? 'tiene' : 'tienen'} suficiente; podés cambiar el depósito o transferir.`
        : '.');
  }

  const productName = data?.product.name ?? '';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Existencias" size="full">
      {loading && !data ? (
        <div className="py-12 text-center text-sm text-gray-500 dark:text-slate-400">Consultando existencias…</div>
      ) : error || !data ? (
        <div className="py-10 flex flex-col items-center gap-3 text-sm text-gray-500 dark:text-slate-400">
          No se pudieron consultar las existencias.
          <Button type="button" variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="w-4 h-4 mr-1.5" />Reintentar
          </Button>
        </div>
      ) : (
        <div className={clsx('space-y-5', loading && 'opacity-60')}>
          {/* Producto */}
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-gray-900 dark:text-white">{productName}</p>
              <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-gray-600 dark:text-slate-300">
                {data.product.sku && <span className="rounded-md bg-gray-100 dark:bg-slate-700 px-2 py-0.5">SKU {data.product.sku}</span>}
                {data.product.barcode && data.product.barcode !== data.product.sku && (
                  <span className="rounded-md bg-gray-100 dark:bg-slate-700 px-2 py-0.5">Cód. {data.product.barcode}</span>
                )}
                {(variantId || data.product.hasVariants) && (
                  <span className="rounded-md bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300 px-2 py-0.5">
                    {variantId ? `Variante ${variantName ?? ''}`.trim() : 'Sin variante elegida: stock sin variante'}
                  </span>
                )}
              </div>
            </div>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Actualizar existencias" title="Actualizar"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-700">
              <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            </button>
          </div>

          {alert && (
            <div className={clsx('flex gap-2.5 items-start rounded-lg border px-3.5 py-2.5 text-sm leading-snug', toneCls)}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{alert}</span>
            </div>
          )}

          {/* Resumen */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl border border-gray-200 dark:border-slate-700 px-3.5 py-3">
              <p className="text-xs text-gray-500 dark:text-slate-400">Stock físico</p>
              <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{qty(data.totals.quantity)}</p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                en {data.warehouses.filter((w) => w.quantity > 0).length} depósito{data.warehouses.filter((w) => w.quantity > 0).length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 px-3.5 py-3">
              <p className="text-xs text-amber-800 dark:text-amber-300">Reservado</p>
              <p className="text-2xl font-bold tabular-nums text-amber-800 dark:text-amber-300">{qty(data.totals.reserved)}</p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                {data.reservations.length} comprobante{data.reservations.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className={clsx('rounded-xl border px-3.5 py-3', toneCls)}>
              <p className="text-xs">Disponible</p>
              <p className="text-2xl font-bold tabular-nums">{qty(data.totals.available)}</p>
              <p className="text-[11px]">stock − reservado</p>
            </div>
            <div className="rounded-xl border border-dashed border-indigo-200 dark:border-indigo-800 px-3.5 py-3">
              <p className="text-xs text-indigo-700 dark:text-indigo-300">Después de esta venta</p>
              <p className={clsx('text-2xl font-bold tabular-nums', afterSale < 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white')}>
                {qty(afterSale)}
              </p>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">
                línea: {qty(requestedQty)} u. en {docWarehouse?.warehouseName ?? 'el depósito'}
              </p>
            </div>
          </div>

          {/* Por depósito */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Por depósito</h3>
              <span className="hidden sm:flex items-center gap-3 text-[11px] text-gray-500 dark:text-slate-400">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Disponible</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />Reservado</span>
              </span>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2">Depósito</th>
                    <th className="text-right font-semibold px-3 py-2">Stock</th>
                    <th className="text-right font-semibold px-3 py-2">Reservado</th>
                    <th className="text-right font-semibold px-3 py-2">Disponible</th>
                    <th className="px-4 py-2 w-[28%]"><span className="sr-only">Gráfico</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.warehouses.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-4 text-center text-gray-500 dark:text-slate-400">No hay depósitos activos.</td></tr>
                  )}
                  {data.warehouses.map((w) => {
                    const isDoc = w.warehouseId === docWarehouseId;
                    const low = w.minQuantity != null && w.available < w.minQuantity;
                    const sub = [
                      isDoc && 'Depósito del comprobante',
                      !w.isActive && 'Inactivo',
                      w.minQuantity != null ? `Mínimo ${qty(w.minQuantity)}` : null,
                      low && w.available > 0 && 'bajo mínimo',
                    ].filter(Boolean).join(' · ');
                    return (
                      <tr key={w.warehouseId} className={clsx('border-t border-gray-100 dark:border-slate-700', isDoc && 'bg-indigo-50/70 dark:bg-indigo-900/20')}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-gray-900 dark:text-white">{w.warehouseName}</p>
                          {sub && (
                            <p className={clsx('text-[11px]', low ? 'text-amber-700 dark:text-amber-400' : isDoc ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-500 dark:text-slate-400')}>{sub}</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-gray-700 dark:text-slate-300">{qty(w.quantity)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-amber-700 dark:text-amber-400">{qty(w.reserved)}</td>
                        <td className={clsx('px-3 py-2.5 text-right tabular-nums font-semibold',
                          w.available <= 0 ? 'text-red-600 dark:text-red-400' : low ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400')}>
                          {qty(w.available)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-700 flex overflow-hidden" aria-hidden="true">
                            <div className="bg-emerald-500" style={{ width: `${(Math.max(0, w.available) / maxQty) * 100}%` }} />
                            <div className="bg-amber-500" style={{ width: `${(Math.min(w.reserved, Math.max(0, w.quantity)) / maxQty) * 100}%` }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Reservas */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Quién tiene reservado</h3>
            {data.reservations.length === 0 && data.unattributed.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-slate-400 rounded-lg bg-gray-50 dark:bg-slate-800/60 px-3 py-2">
                No hay reservas activas para este producto.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {data.reservations.map((r) => (
                  <li key={`${r.kind}-${r.id}`} className="flex items-center gap-3 rounded-lg bg-gray-50 dark:bg-slate-800/60 px-3 py-2 text-sm">
                    <span className="shrink-0 rounded-md bg-indigo-50 dark:bg-indigo-900/40 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {KIND_LABEL[r.kind]}
                    </span>
                    <Link
                      to={r.kind === 'INVOICE' ? `/invoices/${r.id}` : `/orden-pedidos/${r.id}`}
                      target="_blank"
                      rel="noopener"
                      title="Abrir en otra pestaña"
                      className="shrink-0 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                    >
                      {r.number}
                    </Link>
                    <span className="flex-1 min-w-0 truncate text-gray-600 dark:text-slate-300">
                      {[r.customerName, r.warehouseName].filter(Boolean).join(' · ')}
                    </span>
                    <span className="shrink-0 text-xs text-gray-500 dark:text-slate-400">{formatDate(r.date)}</span>
                    <span className="shrink-0 w-16 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">{qty(r.quantity)} u.</span>
                  </li>
                ))}
                {data.unattributed.map((u) => (
                  <li key={`u-${u.warehouseId}`} className="flex items-center gap-3 rounded-lg border border-dashed border-gray-200 dark:border-slate-700 px-3 py-2 text-sm">
                    <span className="flex-1 min-w-0 text-gray-600 dark:text-slate-300">
                      Otras reservas en {u.warehouseName}
                      <span className="block text-[11px] text-gray-500 dark:text-slate-400">Sin comprobante visible en este modo (o anteriores al registro de reservas).</span>
                    </span>
                    <span className="shrink-0 w-16 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">{qty(u.quantity)} u.</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 dark:border-slate-700 pt-4">
            <span className="text-xs text-gray-500 dark:text-slate-400">Solo consulta: no modifica el comprobante.</span>
            <div className="flex gap-2">
              <Link
                to={`/products/${data.product.id}`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-300 dark:border-slate-600 text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700"
              >
                Ver ficha del producto <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <Button type="button" size="sm" onClick={onClose}>Cerrar</Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
