import { useState, useEffect, useMemo, useCallback } from 'react';
import { Plus, Edit, Trash2, Layers, Search, Power, Shirt } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Button, Modal, Input } from '../../components/ui';
import { PageHeader, ConfirmDialog } from '../../components/shared';
import { categoriesService } from '../../services';
import type { Category } from '../../types';

const categorySchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  description: z.string().optional().nullable(),
  isActive: z.boolean(),
  allowsVariants: z.boolean(),
});
type CategoryFormData = z.infer<typeof categorySchema>;

// ── Helpers ──────────────────────────────────────────────────────
const AVATAR_COLORS = [
  'bg-violet-100 text-violet-700 ring-violet-200',
  'bg-blue-100 text-blue-700 ring-blue-200',
  'bg-emerald-100 text-emerald-700 ring-emerald-200',
  'bg-amber-100 text-amber-700 ring-amber-200',
  'bg-rose-100 text-rose-700 ring-rose-200',
  'bg-cyan-100 text-cyan-700 ring-cyan-200',
  'bg-orange-100 text-orange-700 ring-orange-200',
  'bg-pink-100 text-pink-700 ring-pink-200',
  'bg-primary-100 text-primary-700 ring-primary-200',
  'bg-teal-100 text-teal-700 ring-teal-200',
];

function avatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

// ── Category card ───────────────────────────────────────────────────
function CategoryCard({
  category,
  onEdit,
  onDelete,
}: {
  category: Category;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const color = avatarColor(category.name);

  return (
    <div
      onClick={onEdit}
      className="group relative bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-primary-300 dark:hover:border-primary-500 hover:shadow-md rounded-xl p-4 cursor-pointer transition-all duration-150 select-none flex items-center gap-3"
    >
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-base font-bold ring-1 transition-all duration-150 group-hover:ring-2 ${color}`}
      >
        {category.name.charAt(0).toUpperCase()}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-primary-700 dark:group-hover:text-primary-400 truncate leading-tight transition-colors duration-150">
          {category.name}
        </p>
        {category.description && (
          <p className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">{category.description}</p>
        )}
        <p className={`text-[11px] mt-0.5 leading-none font-medium ${category.isActive ? 'text-emerald-600' : 'text-slate-400 dark:text-slate-500'}`}>
          {category.isActive ? 'Activa' : 'Inactiva'}
        </p>
      </div>

      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex-shrink-0">
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          title="Editar"
          className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 transition-[background-color,color] duration-150 active:scale-[0.92]"
        >
          <Edit className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          title="Eliminar"
          className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-[background-color,color] duration-150 active:scale-[0.92]"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center gap-3 animate-pulse">
      <div className="w-10 h-10 bg-slate-100 dark:bg-slate-700 rounded-xl flex-shrink-0" />
      <div className="flex-1">
        <div className="h-3.5 w-28 bg-slate-100 dark:bg-slate-700 rounded mb-2" />
        <div className="h-2.5 w-16 bg-slate-100 dark:bg-slate-700 rounded" />
      </div>
    </div>
  );
}

function ModalToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all duration-150 select-none ${
        checked
          ? 'bg-emerald-50/70 border-emerald-200'
          : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600'
      }`}
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
        checked ? 'bg-emerald-100 text-emerald-600' : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-400 dark:text-slate-500'
      }`}>
        <Power className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1">
        <p className={`text-sm font-medium leading-none ${checked ? 'text-emerald-800' : 'text-slate-600 dark:text-slate-300'}`}>
          Categoría activa
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-none">
          Solo las categorías activas aparecen al cargar productos.
        </p>
      </div>
      <div
        className={`relative flex-shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-600'}`}
        style={{ width: 36, height: 20 }}
      >
        <span
          className={`absolute top-[3px] w-[14px] h-[14px] bg-white rounded-full shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-[17px]' : 'translate-x-[3px]'
          }`}
        />
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    </label>
  );
}

type FilterTab = 'all' | 'active' | 'inactive';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFirstLoad, setIsFirstLoad] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
    defaultValues: { isActive: true },
  });

  const isActiveVal = watch('isActive') ?? true;
  const allowsVariantsVal = watch('allowsVariants') ?? false;

  const fetchCategories = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await categoriesService.getAll();
      setCategories(data);
    } catch {
      toast.error('Error al cargar categorías');
    } finally {
      setIsLoading(false);
      setIsFirstLoad(false);
    }
  }, []);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);

  const activeCount = useMemo(() => categories.filter((r) => r.isActive).length, [categories]);
  const inactiveCount = categories.length - activeCount;

  const filtered = useMemo(() => {
    let base = categories;
    if (activeTab === 'active') base = categories.filter((r) => r.isActive);
    else if (activeTab === 'inactive') base = categories.filter((r) => !r.isActive);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => r.name.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q));
  }, [categories, activeTab, search]);

  const openModal = (category?: Category) => {
    if (category) {
      setEditingCategory(category);
      reset({
        name: category.name,
        description: category.description,
        isActive: category.isActive,
        allowsVariants: category.allowsVariants ?? false,
      });
    } else {
      setEditingCategory(null);
      reset({ name: '', description: null, isActive: true, allowsVariants: false });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
    reset();
  };

  const onSubmit = async (data: CategoryFormData) => {
    setIsSaving(true);
    try {
      if (editingCategory) {
        await categoriesService.update(editingCategory.id, data);
        toast.success('Categoría actualizada');
      } else {
        await categoriesService.create(data);
        toast.success('Categoría creada');
      }
      closeModal();
      fetchCategories();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al guardar categoría');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await categoriesService.delete(deleteId);
      toast.success('Categoría eliminada');
      setDeleteId(null);
      fetchCategories();
    } catch {
      toast.error('Error al eliminar categoría. Verificá que no tenga productos asociados.');
    } finally {
      setIsDeleting(false);
    }
  };

  const tabs: { id: FilterTab; label: string; count: number }[] = [
    { id: 'all',      label: 'Todas',     count: categories.length },
    { id: 'active',   label: 'Activas',   count: activeCount },
    { id: 'inactive', label: 'Inactivas', count: inactiveCount },
  ];

  return (
    <div>
      <PageHeader
        title="Categorías"
        subtitle={
          isFirstLoad
            ? undefined
            : `${categories.length} ${categories.length === 1 ? 'categoría' : 'categorías'} · ${activeCount} activas`
        }
        actions={
          <Button onClick={() => openModal()}>
            <Plus className="w-4 h-4 mr-2" />
            Nueva categoría
          </Button>
        }
      />

      {!isFirstLoad && categories.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                    activeTab === tab.id ? 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300' : 'bg-slate-200 dark:bg-slate-600 text-slate-500 dark:text-slate-400'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="relative w-52">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar categorías..."
              className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg placeholder-slate-400 text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 transition-[border-color,box-shadow] duration-150"
            />
          </div>
        </div>
      )}

      {isFirstLoad && isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-20">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center mb-4">
            <Layers className="w-7 h-7 text-slate-300 dark:text-slate-500" />
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {search ? 'Sin resultados' : activeTab !== 'all' ? 'Sin categorías en esta vista' : 'Sin categorías'}
          </p>
          <p className="text-sm text-slate-400 dark:text-slate-500 max-w-xs leading-relaxed mb-5">
            {search
              ? `No se encontraron categorías para "${search}".`
              : activeTab !== 'all'
              ? 'Probá con otro filtro o creá uno nuevo.'
              : 'Creá tu primera categoría para clasificar líneas de productos.'}
          </p>
          {!search && activeTab === 'all' && (
            <Button onClick={() => openModal()}>
              <Plus className="w-4 h-4 mr-2" />
              Nueva categoría
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              onEdit={() => openModal(category)}
              onDelete={() => setDeleteId(category.id)}
            />
          ))}
          {activeTab === 'all' && !search && (
            <button
              onClick={() => openModal()}
              className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-200 dark:border-slate-600 rounded-xl py-4 px-4 text-slate-400 dark:text-slate-500 hover:border-primary-300 dark:hover:border-primary-500 hover:text-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-900/20 transition-all duration-150 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span className="text-xs font-medium">Nueva categoría</span>
            </button>
          )}
        </div>
      )}

      {/* ── Modal ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingCategory ? `Editar "${editingCategory.name}"` : 'Nueva categoría'}
        size="sm"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nombre *"
            placeholder="Ej: Electrónica, Indumentaria, Alimentos…"
            {...register('name')}
            error={errors.name?.message}
            autoFocus
          />

          <Input
            label="Descripción (opcional)"
            placeholder="Breve descripción de la categoría"
            {...register('description')}
          />

          <ModalToggle
            checked={isActiveVal}
            onChange={(v) => setValue('isActive', v)}
          />

          <label
            className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all duration-150 select-none ${
              allowsVariantsVal
                ? 'bg-violet-50/70 border-violet-200'
                : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
                allowsVariantsVal
                  ? 'bg-violet-100 text-violet-600'
                  : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-400 dark:text-slate-500'
              }`}
            >
              <Shirt className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1">
              <p
                className={`text-sm font-medium leading-none ${
                  allowsVariantsVal ? 'text-violet-800' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Admite variantes
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-snug">
                Activá si los productos de esta categoría tienen talles, colores u otros atributos (ej. indumentaria).
              </p>
            </div>
            <div
              className={`relative flex-shrink-0 rounded-full transition-colors duration-200 ${
                allowsVariantsVal ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-600'
              }`}
              style={{ width: 36, height: 20 }}
            >
              <span
                className={`absolute top-[3px] w-[14px] h-[14px] bg-white rounded-full shadow-sm transition-transform duration-200 ${
                  allowsVariantsVal ? 'translate-x-[17px]' : 'translate-x-[3px]'
                }`}
              />
            </div>
            <input
              type="checkbox"
              checked={allowsVariantsVal}
              onChange={(e) => setValue('allowsVariants', e.target.checked)}
              className="sr-only"
            />
          </label>

          <div className="flex gap-2.5 pt-1">
            <Button type="submit" isLoading={isSaving}>
              {editingCategory ? 'Guardar cambios' : 'Crear categoría'}
            </Button>
            <Button type="button" variant="outline" onClick={closeModal} disabled={isSaving}>
              Cancelar
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Delete confirm ── */}
      <ConfirmDialog
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Eliminar categoría"
        message="¿Eliminar esta categoría? Los productos asociados quedarán sin categoría asignada."
        confirmText="Eliminar"
        isLoading={isDeleting}
      />
    </div>
  );
}
