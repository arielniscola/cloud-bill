import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit, Trash2, Users, Mail, Phone, Upload, X, SlidersHorizontal, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card } from '../../components/ui';
import { PageHeader, SearchInput, ConfirmDialog, CsvImportModal } from '../../components/shared';
import { customersService } from '../../services';
import { TAX_CONDITIONS, SALE_CONDITIONS, DEFAULT_PAGE_SIZE } from '../../utils/constants';
import { formatCuit } from '../../utils/formatters';
import type { Customer, TaxCondition } from '../../types';
import DataTable from '../../components/shared/DataTable';
import type { Column } from '../../components/shared/DataTable';

// ── Tax condition config ─────────────────────────────────────────
const TAX_BADGE: Record<TaxCondition, { label: string; className: string }> = {
  RESPONSABLE_INSCRIPTO: { label: 'Resp. Inscripto', className: 'bg-primary-50 text-primary-700 border border-primary-200' },
  MONOTRIBUTISTA:        { label: 'Monotributista',  className: 'bg-violet-50 text-violet-700 border border-violet-200' },
  EXENTO:                { label: 'Exento',           className: 'bg-amber-50 text-amber-700 border border-amber-200' },
  CONSUMIDOR_FINAL:      { label: 'Cons. Final',      className: 'bg-slate-100 text-slate-600 border border-slate-200' },
};

// ── Avatar ───────────────────────────────────────────────────────
const AVATAR_COLORS = [
  'bg-violet-100 text-violet-700',
  'bg-blue-100 text-blue-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-cyan-100 text-cyan-700',
  'bg-primary-100 text-primary-700',
  'bg-teal-100 text-teal-700',
];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

// ── Filter tabs ──────────────────────────────────────────────────
type FilterTab = 'all' | 'active' | 'inactive';

export default function CustomersPage() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [taxConditionFilter, setTaxConditionFilter] = useState('');
  const [saleConditionFilter, setSaleConditionFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Derive isActive filter from tab
  const isActiveFilter = tab === 'all' ? undefined : tab === 'active';
  const hasFilters = !!(taxConditionFilter || saleConditionFilter || cityFilter);

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await customersService.getAll({
        page,
        limit,
        search,
        isActive: isActiveFilter,
        taxCondition: (taxConditionFilter || undefined) as any,
        saleCondition: saleConditionFilter || undefined,
        city: cityFilter || undefined,
      });
      setCustomers(response.data);
      setTotal(response.total);
    } catch {
      toast.error('Error al cargar clientes');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, search, isActiveFilter, taxConditionFilter, saleConditionFilter, cityFilter]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const handleDelete = async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await customersService.delete(deleteId);
      toast.success('Cliente eliminado');
      setDeleteId(null);
      fetchCustomers();
    } catch {
      toast.error('Error al eliminar cliente');
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Cliente',
      render: (c) => (
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-sm font-bold ${avatarColor(c.name)}`}>
            {c.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate leading-tight">{c.name}</p>
            {c.email && (
              <p className="text-xs text-slate-400 truncate leading-none mt-0.5 flex items-center gap-1">
                <Mail className="w-3 h-3 flex-shrink-0" />
                {c.email}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'taxId',
      header: 'CUIT / CUIL',
      render: (c) =>
        c.taxId
          ? <span className="font-mono text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded">{formatCuit(c.taxId)}</span>
          : <span className="text-slate-300 dark:text-slate-600">—</span>,
    },
    {
      key: 'taxCondition',
      header: 'Condición IVA',
      render: (c) => {
        const cfg = TAX_BADGE[c.taxCondition];
        return (
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${cfg.className}`}>
            {cfg.label}
          </span>
        );
      },
    },
    {
      key: 'phone',
      header: 'Teléfono',
      render: (c) =>
        c.phone
          ? (
            <span className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
              <Phone className="w-3 h-3 text-slate-400 dark:text-slate-500 flex-shrink-0" />
              {c.phone}
            </span>
          )
          : <span className="text-slate-300 dark:text-slate-600">—</span>,
    },
    {
      key: 'isActive',
      header: 'Estado',
      render: (c) => (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${c.isActive ? 'text-emerald-700' : 'text-slate-400'}`}>
          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${c.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />
          {c.isActive ? 'Activo' : 'Inactivo'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (c) => (
        <div className="flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <button
            title="Editar"
            onClick={(e) => { e.stopPropagation(); navigate(`/customers/${c.id}/edit`); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition-[background-color,color] duration-150"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button
            title="Eliminar"
            onClick={(e) => { e.stopPropagation(); setDeleteId(c.id); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-[background-color,color] duration-150"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'active', label: 'Activos' },
    { id: 'inactive', label: 'Inactivos' },
  ];

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <PageHeader
        title="Clientes"
        subtitle={`${total} ${total === 1 ? 'cliente' : 'clientes'}${tab !== 'all' ? (tab === 'active' ? ' activos' : ' inactivos') : ''}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setShowImport(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Importar CSV
            </Button>
            <Button onClick={() => navigate('/customers/new')}>
              <Plus className="w-4 h-4 mr-2" />
              Nuevo cliente
            </Button>
          </div>
        }
      />

      <Card padding="none">
        {/* Toolbar */}
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 space-y-2.5">
          {/* Row 1: tabs + search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => { setTab(t.id); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                    tab === t.id
                      ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <SearchInput
              value={search}
              onChange={(v) => { setSearch(v); setPage(1); }}
              placeholder="Buscar por nombre, CUIT, email…"
              className="w-72"
            />
          </div>

          {/* Row 2: filters */}
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />

            {/* Condición IVA */}
            <select
              value={taxConditionFilter}
              onChange={(e) => { setTaxConditionFilter(e.target.value); setPage(1); }}
              className={`h-[34px] px-2.5 pr-7 text-xs rounded-lg border transition-all appearance-none focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 ${
                taxConditionFilter
                  ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300'
                  : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}
              style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center' }}
            >
              <option value="">Condición IVA</option>
              {Object.entries(TAX_CONDITIONS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>

            {/* Condición de venta */}
            <select
              value={saleConditionFilter}
              onChange={(e) => { setSaleConditionFilter(e.target.value); setPage(1); }}
              className={`h-[34px] px-2.5 pr-7 text-xs rounded-lg border transition-all appearance-none focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 ${
                saleConditionFilter
                  ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300'
                  : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}
              style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center' }}
            >
              <option value="">Condición de venta</option>
              {Object.entries(SALE_CONDITIONS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>

            {/* Ciudad */}
            <div className="relative">
              <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={cityFilter}
                onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
                placeholder="Ciudad"
                className={`h-[34px] pl-7 pr-3 text-xs rounded-lg border transition-all focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 w-36 ${
                  cityFilter
                    ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 placeholder:text-primary-400'
                    : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500'
                }`}
              />
            </div>

            {hasFilters && (
              <button
                onClick={() => { setTaxConditionFilter(''); setSaleConditionFilter(''); setCityFilter(''); setPage(1); }}
                className="flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <DataTable
          columns={columns}
          data={customers}
          isLoading={isLoading}
          keyExtractor={(c) => c.id}
          onRowClick={(c) => navigate(`/customers/${c.id}`)}
          emptyMessage={
            search
              ? `Sin resultados para "${search}"`
              : tab === 'active'
              ? 'No hay clientes activos'
              : tab === 'inactive'
              ? 'No hay clientes inactivos'
              : 'No hay clientes registrados'
          }
          pagination={
            total > 0
              ? {
                  page,
                  totalPages,
                  limit,
                  total,
                  onPageChange: setPage,
                  onLimitChange: (l) => { setLimit(l); setPage(1); },
                }
              : undefined
          }
        />

        {/* Empty state (no data + no search) */}
        {!isLoading && customers.length === 0 && !search && tab === 'all' && (
          <div className="flex flex-col items-center justify-center text-center py-16">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center mb-4">
              <Users className="w-7 h-7 text-slate-300 dark:text-slate-500" />
            </div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">Sin clientes</p>
            <p className="text-sm text-slate-400 dark:text-slate-500 max-w-xs leading-relaxed mb-5">
              Registrá tu primer cliente para poder emitirle facturas y remitos.
            </p>
            <Button onClick={() => navigate('/customers/new')}>
              <Plus className="w-4 h-4 mr-2" />
              Nuevo cliente
            </Button>
          </div>
        )}
      </Card>

      <ConfirmDialog
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Eliminar cliente"
        message="¿Estás seguro de que deseas eliminar este cliente? Esta acción no se puede deshacer."
        confirmText="Eliminar"
        isLoading={isDeleting}
      />

      {showImport && (
        <CsvImportModal
          entity="customers"
          onClose={() => setShowImport(false)}
          onSuccess={() => { setShowImport(false); fetchCustomers(); }}
        />
      )}
    </div>
  );
}
