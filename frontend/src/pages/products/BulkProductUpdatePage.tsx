import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { clsx } from 'clsx';
import { useListKeyboardNav } from '../../hooks/useListKeyboardNav';
import { Save, RefreshCw, CheckSquare, Square, ChevronDown, X, Wand2, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { SupplierSearchSelect, PageHeader, SearchInput, ConfirmDialog } from '../../components/shared';
import { productsService, rubrosService, brandsService, suppliersService } from '../../services';
import type { Product, Rubro, Brand, Supplier } from '../../types';
import type { ProductFilters } from '../../types/product.types';

const TAX_RATES = [0, 10.5, 21, 27];

// ── Filter select (native) ───────────────────────────────────────
function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className={clsx('appearance-none pl-3 pr-7 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-500/30',
          value ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 text-primary-700 dark:text-primary-400'
                : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300')}>
        <option value="">{label}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
    </div>
  );
}

// ── Searchable select ────────────────────────────────────────────
function FilterSearchSelect({ placeholder, value, onChange, options }: {
  placeholder: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => options.find((o) => o.value === value) ?? null, [options, value]);
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setQuery(''); } };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  const select = (v: string) => { onChange(v); setOpen(false); setQuery(''); };
  const { activeIndex, listRef, onKeyDown, optionProps } = useListKeyboardNav({
    count: filtered.length,
    isOpen: open,
    resetKey: query,
    onSelect: (idx) => { if (filtered[idx]) select(filtered[idx].value); },
    onEscape: () => { setOpen(false); setQuery(''); },
  });
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)}
        className={clsx('flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-medium rounded-lg border transition-all duration-150 min-w-[120px]',
          value ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 text-primary-700 dark:text-primary-400'
                : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-300')}>
        <span className="flex-1 text-left truncate max-w-[140px]">{selected ? selected.label : placeholder}</span>
        {value
          ? <X className="w-3 h-3 shrink-0 opacity-60 hover:opacity-100" onClick={(e) => { e.stopPropagation(); onChange(''); }} />
          : <ChevronDown className="w-3 h-3 shrink-0 opacity-50" />}
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg w-56 overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-700">
            <input autoFocus type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} placeholder="Buscar…"
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-400" />
          </div>
          <div ref={listRef} role="listbox" className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 ? <p className="px-3 py-2 text-xs text-slate-400">Sin resultados</p>
              : filtered.map((o, idx) => (
                <button key={o.value} type="button" {...optionProps(idx)} onClick={() => select(o.value)}
                  className={clsx('w-full text-left px-3 py-2 text-xs transition-colors',
                    o.value === value ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 font-medium'
                                      : 'text-slate-700 dark:text-slate-300',
                    idx === activeIndex && (o.value === value ? 'bg-primary-100 dark:bg-primary-900/50' : 'bg-slate-100 dark:bg-slate-700'))}>
                  {o.label}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Apply-field row (checkbox + control) ─────────────────────────
function ApplyRow({ enabled, onToggle, label, children }: {
  enabled: boolean; onToggle: (v: boolean) => void; label: string; children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <label className="flex items-center gap-2 w-40 shrink-0 cursor-pointer select-none">
        <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} className="w-3.5 h-3.5 rounded text-primary-600" />
        <span className={clsx('text-xs font-medium', enabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500')}>{label}</span>
      </label>
      <div className={clsx('flex-1', !enabled && 'opacity-40 pointer-events-none')}>{children}</div>
    </div>
  );
}

const ctrlCls = 'w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-400';

// ── Main page ─────────────────────────────────────────────────────
export default function BulkProductUpdatePage() {

  // Filters
  const [supplierId, setSupplierId] = useState('');
  const [rubroId, setRubroId]       = useState('');
  const [subrubroId, setSubrubroId] = useState('');
  const [brandId, setBrandId]       = useState('');
  const [search, setSearch]         = useState('');

  // Options
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [rubros, setRubros]       = useState<Rubro[]>([]);
  const [brands, setBrands]       = useState<Brand[]>([]);

  const rootRubros = useMemo(() => rubros.filter((c) => !c.parentId), [rubros]);
  const subrubros  = useMemo(() => (rubroId ? rubros.filter((c) => c.parentId === rubroId) : []), [rubros, rubroId]);

  // Products + selection
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal]       = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectAllByFilter, setSelectAllByFilter] = useState(false);
  const [showConfirmByFilter, setShowConfirmByFilter] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving]   = useState(false);

  // Changes to apply
  const [changeBrand, setChangeBrand]   = useState(false);
  const [applyBrandId, setApplyBrandId] = useState('');
  const [changeSupplier, setChangeSupplier]   = useState(false);
  const [applySupplierId, setApplySupplierId] = useState('');
  const [changeTax, setChangeTax]       = useState(false);
  const [applyTaxRate, setApplyTaxRate] = useState(21);
  const [changeRubro, setChangeRubro]   = useState(false);
  const [applyRubroId, setApplyRubroId] = useState('');
  const [applySubrubroId, setApplySubrubroId] = useState('');
  const [changeStatus, setChangeStatus] = useState(false);
  const [applyActive, setApplyActive]   = useState(true);

  const applyRubroChildren = useMemo(
    () => (applyRubroId ? rubros.filter((c) => c.parentId === applyRubroId) : []),
    [rubros, applyRubroId],
  );

  useEffect(() => {
    Promise.all([
      suppliersService.getAll({ limit: 200, isActive: true }),
      rubrosService.getAll(),
      brandsService.getAll(),
    ]).then(([s, r, b]) => { setSuppliers(s.data); setRubros(r); setBrands(b); }).catch(() => {});
  }, []);

  // Filtro efectivo: subrubro si hay uno elegido, si no el rubro padre (el
  // backend ya expande a sus subrubros solo) — se manda tal cual al listado
  // Y a la actualización masiva por filtro, para que sean siempre el mismo set.
  const currentFilters = useMemo((): ProductFilters => ({
    rubroId: subrubroId || rubroId || undefined,
    brandId: brandId || undefined,
    supplierId: supplierId || undefined,
    search: search || undefined,
  }), [subrubroId, rubroId, brandId, supplierId, search]);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await productsService.getAll({ ...currentFilters, limit: 500 });
      setProducts(result.data);
      setTotal(result.total);
      setSelected((prev) => new Set([...prev].filter((id) => result.data.some((p) => p.id === id))));
    } catch {
      toast.error('Error al cargar productos');
    } finally {
      setIsLoading(false);
    }
  }, [currentFilters]);

  useEffect(() => { loadProducts(); }, [loadProducts]);
  // Cambiar cualquier filtro invalida la selección "todos por filtro" previa.
  useEffect(() => { setSelectAllByFilter(false); }, [currentFilters]);

  const allSelected = products.length > 0 && products.every((p) => selected.has(p.id));
  const toggle = (id: string) => {
    setSelectAllByFilter(false);
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const toggleAll = () => {
    setSelectAllByFilter(false);
    setSelected(allSelected ? new Set() : new Set(products.map((p) => p.id)));
  };

  const hasChanges = changeBrand || changeTax || changeRubro || changeStatus || changeSupplier;
  const targetCount = selectAllByFilter ? total : selected.size;

  const buildPatch = (): { brandId?: string | null; taxRate?: number; rubroId?: string | null; supplierId?: string | null; isActive?: boolean } => {
    const data: { brandId?: string | null; taxRate?: number; rubroId?: string | null; supplierId?: string | null; isActive?: boolean } = {};
    if (changeBrand)    data.brandId    = applyBrandId || null;
    if (changeTax)      data.taxRate    = applyTaxRate;
    if (changeRubro)    data.rubroId    = (applySubrubroId || applyRubroId) || null;
    if (changeSupplier) data.supplierId = applySupplierId || null;
    if (changeStatus)   data.isActive   = applyActive;
    return data;
  };

  const handleSaveClick = () => {
    if (targetCount === 0) { toast.error('Seleccioná al menos un producto'); return; }
    if (!hasChanges)       { toast.error('Activá al menos un campo a actualizar'); return; }
    if (selectAllByFilter) { setShowConfirmByFilter(true); return; }
    handleSave();
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = selectAllByFilter
        ? await productsService.bulkUpdateByFilter(currentFilters, buildPatch())
        : await productsService.bulkUpdate([...selected], buildPatch());
      toast.success(`${res.updated} producto(s) actualizado(s)`);
      setSelected(new Set());
      setSelectAllByFilter(false);
      setShowConfirmByFilter(false);
      loadProducts();
    } catch {
      toast.error('Error al actualizar productos');
    } finally {
      setIsSaving(false);
    }
  };

  const brandName = (p: Product) => p.brand?.name ?? '—';
  const rubroName = (p: Product) => p.rubro?.name ?? '—';

  return (
    <div>
      <PageHeader
        title="Actualización masiva de productos"
        subtitle="Cambiá marca, alícuota, rubro/subrubro o estado por lote"
        backTo="/products"
        actions={
          <Button onClick={handleSaveClick} isLoading={isSaving} disabled={targetCount === 0 || !hasChanges}>
            <Save className="w-4 h-4 mr-2" /> Aplicar a {targetCount} seleccionado{targetCount !== 1 ? 's' : ''}
          </Button>
        }
      />

      {/* Filters */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 mb-4 flex flex-wrap gap-3 items-center">
        <FilterSearchSelect placeholder="Proveedor" value={supplierId} onChange={setSupplierId} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSearchSelect placeholder="Rubro" value={rubroId} onChange={(id) => { setRubroId(id); setSubrubroId(''); }} options={rootRubros.map((c) => ({ value: c.id, label: c.name }))} />
        {subrubros.length > 0 && (
          <FilterSearchSelect placeholder="Subrubro" value={subrubroId} onChange={setSubrubroId} options={subrubros.map((c) => ({ value: c.id, label: c.name }))} />
        )}
        <FilterSelect label="Marca" value={brandId} onChange={setBrandId} options={brands.map((b) => ({ value: b.id, label: b.name }))} />
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar nombre o SKU…" className="w-56" />
        <button onClick={loadProducts} className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20" title="Recargar">
          <RefreshCw className={clsx('w-4 h-4', isLoading && 'animate-spin')} />
        </button>
      </div>

      {/* Banner: hay más productos que los cargados — ofrece aplicar por filtro */}
      {!isLoading && total > products.length && (
        <div className={clsx('rounded-xl px-4 py-3 mb-4 flex items-center gap-3 border',
          selectAllByFilter ? 'bg-primary-600 border-primary-600 text-white' : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-300')}>
          <Layers className="w-4 h-4 shrink-0" />
          <p className="text-xs flex-1">
            {selectAllByFilter
              ? `Se va a aplicar el cambio a los ${total} productos que coinciden con el filtro (no solo a los ${products.length} que se ven en pantalla).`
              : `Se muestran los primeros ${products.length} de ${total} productos que coinciden con el filtro.`}
          </p>
          <button
            onClick={() => { setSelected(new Set()); setSelectAllByFilter((v) => !v); }}
            className={clsx('shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors',
              selectAllByFilter ? 'bg-white text-primary-700 hover:bg-primary-50' : 'bg-amber-600 text-white hover:bg-amber-700')}
          >
            {selectAllByFilter ? 'Cancelar' : `Aplicar a los ${total} del filtro`}
          </button>
        </div>
      )}

      {/* Changes to apply */}
      <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-700 rounded-xl px-4 py-3 mb-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-primary-300 mb-1">
          <Wand2 className="w-3.5 h-3.5" /> Cambios a aplicar a los seleccionados
        </p>
        <ApplyRow enabled={changeBrand} onToggle={setChangeBrand} label="Marca">
          <select className={ctrlCls} value={applyBrandId} onChange={(e) => setApplyBrandId(e.target.value)}>
            <option value="">(sin marca)</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </ApplyRow>
        <ApplyRow enabled={changeTax} onToggle={setChangeTax} label="Alícuota IVA">
          <select className={ctrlCls} value={applyTaxRate} onChange={(e) => setApplyTaxRate(parseFloat(e.target.value))}>
            {TAX_RATES.map((t) => <option key={t} value={t}>{t === 0 ? 'Exento / 0%' : `${t}%`}</option>)}
          </select>
        </ApplyRow>
        <ApplyRow enabled={changeRubro} onToggle={setChangeRubro} label="Rubro / Subrubro">
          <div className="flex gap-2">
            <select className={ctrlCls} value={applyRubroId} onChange={(e) => { setApplyRubroId(e.target.value); setApplySubrubroId(''); }}>
              <option value="">(sin rubro)</option>
              {rootRubros.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className={ctrlCls} value={applySubrubroId} onChange={(e) => setApplySubrubroId(e.target.value)} disabled={applyRubroChildren.length === 0}>
              <option value="">{applyRubroChildren.length === 0 ? '(sin subrubro)' : 'Subrubro…'}</option>
              {applyRubroChildren.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </ApplyRow>
        <ApplyRow enabled={changeSupplier} onToggle={setChangeSupplier} label="Proveedor">
          <div className="w-64">
            <SupplierSearchSelect
              suppliers={suppliers}
              value={applySupplierId}
              onChange={(id) => setApplySupplierId(id)}
              clearLabel="(sin proveedor)"
              serverSearch
            />
          </div>
        </ApplyRow>
        <ApplyRow enabled={changeStatus} onToggle={setChangeStatus} label="Estado">
          <select className={ctrlCls} value={applyActive ? '1' : '0'} onChange={(e) => setApplyActive(e.target.value === '1')}>
            <option value="1">Activo</option>
            <option value="0">Inactivo</option>
          </select>
        </ApplyRow>
      </div>

      {/* Products table */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
        <div className="grid grid-cols-[32px_1fr_140px_140px_140px_70px_80px] gap-3 px-4 py-2.5 border-b border-slate-100 dark:border-slate-700 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
          <button onClick={toggleAll} className="flex items-center justify-center hover:text-primary-600">
            {allSelected ? <CheckSquare className="w-4 h-4 text-primary-600" /> : <Square className="w-4 h-4" />}
          </button>
          <span>Producto</span>
          <span>Marca</span>
          <span>Rubro</span>
          <span>Proveedor</span>
          <span className="text-right">IVA</span>
          <span className="text-center">Estado</span>
        </div>

        {isLoading ? (
          <div className="py-16 text-center text-sm text-slate-400">Cargando…</div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Sin productos</p>
            <p className="text-xs text-slate-400">Ajustá los filtros para cargar productos</p>
          </div>
        ) : (
          <div className={clsx('divide-y divide-slate-50 dark:divide-slate-700/50 max-h-[55vh] overflow-y-auto', selectAllByFilter && 'opacity-40 pointer-events-none')}>
            {products.map((p) => {
              const sel = selected.has(p.id);
              return (
                <div key={p.id} onClick={() => toggle(p.id)}
                  className={clsx('grid grid-cols-[32px_1fr_140px_140px_140px_70px_80px] gap-3 px-4 py-2.5 items-center cursor-pointer transition-colors',
                    sel ? 'bg-primary-50/60 dark:bg-primary-900/10' : 'hover:bg-slate-50 dark:hover:bg-slate-700/30')}>
                  <button className="flex items-center justify-center text-slate-400 hover:text-primary-600">
                    {sel ? <CheckSquare className="w-4 h-4 text-primary-600" /> : <Square className="w-4 h-4" />}
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate leading-tight">{p.name}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{p.sku}</p>
                  </div>
                  <span className="text-xs text-slate-600 dark:text-slate-400 truncate">{brandName(p)}</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400 truncate">{rubroName(p)}</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400 truncate">{p.supplier?.name ?? '—'}</span>
                  <span className="text-xs text-right tabular-nums text-slate-600 dark:text-slate-400">{Number(p.taxRate)}%</span>
                  <span className="text-center">
                    <span className={clsx('text-[11px] font-semibold px-2 py-0.5 rounded-full',
                      p.isActive ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                 : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400')}>
                      {p.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {!isLoading && products.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
            <span className="text-xs text-slate-400 dark:text-slate-500">
              {selectAllByFilter
                ? `Los ${total} del filtro seleccionados (ignora la tilde por fila)`
                : `${products.length} producto${products.length !== 1 ? 's' : ''} · ${selected.size} seleccionado${selected.size !== 1 ? 's' : ''}`}
            </span>
            <Button onClick={handleSaveClick} isLoading={isSaving} disabled={targetCount === 0 || !hasChanges} size="sm">
              <Save className="w-3.5 h-3.5 mr-1.5" /> Aplicar cambios
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showConfirmByFilter}
        onClose={() => setShowConfirmByFilter(false)}
        onConfirm={handleSave}
        isLoading={isSaving}
        title="Actualización masiva por filtro"
        message={`Vas a modificar ${total} producto${total !== 1 ? 's' : ''} que coinciden con el filtro actual (no solo los que se ven en pantalla). Esta acción no se puede deshacer. ¿Continuar?`}
        confirmText="Aplicar cambios"
      />
    </div>
  );
}
