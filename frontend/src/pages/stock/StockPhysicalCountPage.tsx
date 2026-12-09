import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ClipboardList } from 'lucide-react';
import { Card, Button, Select, Input } from '../../components/ui';
import { PageHeader, ToxicBandBadge } from '../../components/shared';
import { useAgro } from '../../hooks/useAgro';
import { stockService, warehousesService } from '../../services';
import { formatNumber } from '../../utils/formatters';
import type { Stock, Warehouse } from '../../types';

interface CountRow {
  stock: Stock;
  countedQty: string; // user input
  /** Productos con lotes, cuando sobra: a qué lote entra la diferencia. */
  lotNumber: string;
  expiresAt: string;
}

export default function StockPhysicalCountPage() {
  const navigate = useNavigate();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [rows, setRows] = useState<CountRow[]>([]);
  const [reason, setReason] = useState('Conteo físico de inventario');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const agro = useAgro();

  useEffect(() => {
    warehousesService.getAll()
      .then((data) => {
        setWarehouses(data);
        const def = data.find((w) => w.isDefault) || data[0];
        if (def) setSelectedWarehouse(def.id);
      })
      .catch(() => toast.error('Error al cargar almacenes'));
  }, []);

  useEffect(() => {
    if (!selectedWarehouse) return;
    setIsLoading(true);
    stockService.getWarehouseStock(selectedWarehouse)
      .then((stocks) => {
        setRows(stocks.map((s) => ({ stock: s, countedQty: String(Number(s.quantity)), lotNumber: '', expiresAt: '' })));
      })
      .catch(() => toast.error('Error al cargar stock'))
      .finally(() => setIsLoading(false));
  }, [selectedWarehouse]);

  const updateRow = (index: number, patch: Partial<Pick<CountRow, 'countedQty' | 'lotNumber' | 'expiresAt'>>) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, ...patch } : r))
    );
  };

  /** Sobrante de un producto con lotes: se pide a qué lote entra. */
  const surplusNeedsLot = (r: CountRow) => {
    const counted = parseFloat(r.countedQty);
    return r.stock.product?.trackLots === true && !isNaN(counted) && counted > Number(r.stock.quantity);
  };

  const changedRows = rows.filter((r) => {
    const counted = parseFloat(r.countedQty);
    return !isNaN(counted) && counted !== Number(r.stock.quantity);
  });

  const handleSubmit = async () => {
    if (!reason.trim()) {
      toast.error('Ingresa un motivo para el conteo');
      return;
    }
    if (changedRows.length === 0) {
      toast.error('No hay diferencias para registrar');
      return;
    }

    // Agroquímicos: la banda del producto puede exigir lote + vencimiento en el sobrante.
    const missingLot = changedRows.find((r) =>
      surplusNeedsLot(r) && agro.bandRequiresLot(r.stock.product?.toxicBand) && (!r.lotNumber.trim() || !r.expiresAt));
    if (missingLot) {
      toast.error(`"${missingLot.stock.product?.name}" exige lote y vencimiento para el sobrante`);
      return;
    }

    const items = changedRows.map((r) => {
      const newQuantity = parseFloat(r.countedQty);
      const surplus = newQuantity - Number(r.stock.quantity);
      return {
        productId: r.stock.productId,
        newQuantity,
        ...(surplusNeedsLot(r) && r.lotNumber.trim()
          ? { lots: [{ lotNumber: r.lotNumber.trim(), expiresAt: r.expiresAt || null, quantity: surplus }] }
          : {}),
      };
    });

    setIsSaving(true);
    try {
      await stockService.adjustBulk({ warehouseId: selectedWarehouse, items, reason });
      toast.success(`${changedRows.length} ajuste${changedRows.length !== 1 ? 's' : ''} aplicado${changedRows.length !== 1 ? 's' : ''}`);
      navigate('/stock');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al aplicar ajustes');
    } finally {
      setIsSaving(false);
    }
  };

  const warehouseOptions = warehouses.map((w) => ({ value: w.id, label: w.name }));

  return (
    <div>
      <PageHeader
        title="Conteo Físico"
        subtitle="Ajustar el inventario según el recuento real"
        backTo="/stock"
      />

      <div className="space-y-4 max-w-4xl">
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Almacén *"
              options={warehouseOptions}
              value={selectedWarehouse}
              onChange={setSelectedWarehouse}
            />
            <Input
              label="Motivo *"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Conteo mensual de inventario"
            />
          </div>
        </Card>

        {rows.length > 0 && (
          <Card padding="none">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {rows.length} productos · Ingresá las cantidades contadas
                </h3>
              </div>
              {changedRows.length > 0 && (
                <span className="text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 px-2 py-1 rounded-full font-medium">
                  {changedRows.length} diferencia{changedRows.length !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[520px] divide-y divide-slate-100 dark:divide-slate-700">
                {/* Header */}
                <div className="grid grid-cols-12 gap-4 px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase bg-slate-50 dark:bg-slate-700/50">
                  <div className="col-span-2">SKU</div>
                  <div className="col-span-4">Producto</div>
                  <div className="col-span-2 text-right">Sistema</div>
                  <div className="col-span-2 text-right">Contado</div>
                  <div className="col-span-2 text-right">Diferencia</div>
                </div>

                {isLoading ? (
                  <div className="p-8 text-center text-slate-400 dark:text-slate-500">Cargando productos...</div>
                ) : (
                  rows.map((row, index) => {
                    const counted = parseFloat(row.countedQty);
                    const diff = isNaN(counted) ? null : counted - Number(row.stock.quantity);
                    const hasDiff = diff !== null && diff !== 0;

                    return (
                      <div
                        key={row.stock.id}
                        className={`grid grid-cols-12 gap-4 px-4 py-2.5 items-center ${hasDiff ? 'bg-amber-50 dark:bg-amber-900/20' : ''}`}
                      >
                        <div className="col-span-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {row.stock.product?.sku}
                        </div>
                        <div className="col-span-4 text-sm text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5">
                          <ToxicBandBadge band={row.stock.product?.toxicBand} compact />
                          <span className="truncate">{row.stock.product?.name}</span>
                        </div>
                        <div className="col-span-2 text-right text-sm text-slate-600 dark:text-slate-400">
                          {formatNumber(Number(row.stock.quantity), 0)}
                        </div>
                        <div className="col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.countedQty}
                            onChange={(e) => updateRow(index, { countedQty: e.target.value })}
                            className={`w-full border rounded-lg px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-slate-700 dark:text-slate-200 dark:placeholder:text-slate-500 ${
                              hasDiff ? 'border-amber-400 bg-white dark:bg-slate-700' : 'border-slate-300 dark:border-slate-600'
                            }`}
                          />
                        </div>
                        <div className="col-span-2 text-right text-sm font-medium">
                          {diff === null ? (
                            <span className="text-slate-400 dark:text-slate-500">-</span>
                          ) : diff === 0 ? (
                            <span className="text-slate-400 dark:text-slate-500">sin cambios</span>
                          ) : (
                            <span className={diff > 0 ? 'text-green-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                              {diff > 0 ? '+' : ''}{formatNumber(diff, 0)}
                            </span>
                          )}
                        </div>
                        {surplusNeedsLot(row) && (() => {
                          const required = agro.bandRequiresLot(row.stock.product?.toxicBand);
                          return (
                            <div className="col-span-12 grid grid-cols-12 gap-4 -mt-1">
                              <div className="col-span-6 text-[11px] text-right self-center text-slate-500 dark:text-slate-400">
                                Lote del sobrante{required ? ' (obligatorio)' : ' — vacío entra a S/L'}
                              </div>
                              <input
                                aria-label="Lote del sobrante"
                                type="text"
                                maxLength={60}
                                placeholder="N° de lote"
                                value={row.lotNumber}
                                onChange={(e) => updateRow(index, { lotNumber: e.target.value })}
                                className={`col-span-3 border rounded-lg px-2 py-1 text-sm font-mono dark:bg-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                                  required && !row.lotNumber.trim() ? 'border-red-400' : 'border-slate-300 dark:border-slate-600'
                                }`}
                              />
                              <input
                                aria-label="Vencimiento del sobrante"
                                type="date"
                                value={row.expiresAt}
                                onChange={(e) => updateRow(index, { expiresAt: e.target.value })}
                                className={`col-span-3 border rounded-lg px-2 py-1 text-sm dark:bg-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                                  required && !row.expiresAt ? 'border-red-400' : 'border-slate-300 dark:border-slate-600'
                                }`}
                              />
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </Card>
        )}

        <div className="flex gap-3">
          <Button
            onClick={handleSubmit}
            isLoading={isSaving}
            disabled={changedRows.length === 0}
          >
            Aplicar {changedRows.length > 0 ? `${changedRows.length} ajuste${changedRows.length !== 1 ? 's' : ''}` : 'ajustes'}
          </Button>
          <Button variant="outline" onClick={() => navigate('/stock')}>
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
}
