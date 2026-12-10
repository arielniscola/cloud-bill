import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input, Select } from '../../components/ui';
import { CuitInput, PageHeader } from '../../components/shared';
import companiesService from '../../services/companies.service';
import type { CreateCompanyDTO, UpdateCompanyDTO } from '../../types/company.types';
import { ALL_MODULE_KEYS, MODULE_LABELS, moduleIsEnabled, toggleModuleList, type ModuleKey } from '../../types/company.types';
import { clsx } from 'clsx';
import { PLAN_NAMES, PLAN_LABELS, PLAN_DESCRIPTIONS, type PlanName } from '../../utils/planFeatures';
import { useCompanyStore } from '../../stores/company.store';

import { apiErrorMessage } from '../../utils/apiError';

const TAX_OPTIONS = [
  { value: 'RESPONSABLE_INSCRIPTO', label: 'Responsable Inscripto' },
  { value: 'MONOTRIBUTISTA',        label: 'Monotributista' },
  { value: 'EXENTO',                label: 'Exento' },
];

const PLAN_OPTIONS = PLAN_NAMES.map(p => ({ value: p, label: `${PLAN_LABELS[p]} — ${PLAN_DESCRIPTIONS[p]}` }));

export default function CompanyFormPage() {
  const navigate   = useNavigate();
  const { id }     = useParams<{ id: string }>();
  const isEditing  = !!id;
  const { setCompanies: storeSetCompanies } = useCompanyStore();

  const [form, setForm] = useState({
    name: '', cuit: '', address: '', city: '', phone: '', email: '',
    taxCondition: 'RESPONSABLE_INSCRIPTO',
    logoUrl: '',
    plan: 'PRO' as PlanName,
  });
  const [modules, setModules] = useState<string[]>(['ALL']);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving,  setIsSaving]  = useState(false);

  useEffect(() => {
    if (!isEditing) return;
    setIsLoading(true);
    companiesService.getById(id).then(c => {
      setForm({
        name:         c.name,
        cuit:         c.cuit ?? '',
        address:      c.address ?? '',
        city:         c.city ?? '',
        phone:        c.phone ?? '',
        email:        c.email ?? '',
        taxCondition: c.taxCondition,
        logoUrl:      c.logoUrl ?? '',
        plan:         (c.plan as PlanName) ?? 'PRO',
      });
      setModules(c.enabledModules?.length ? c.enabledModules : ['ALL']);
    }).catch(() => toast.error('Error al cargar empresa')).finally(() => setIsLoading(false));
  }, [id, isEditing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modules.length === 0) {
      toast.error('La empresa tiene que tener al menos un módulo activo');
      return;
    }
    setIsSaving(true);
    const payload = {
      name:         form.name,
      cuit:         form.cuit  || null,
      address:      form.address || null,
      city:         form.city   || null,
      phone:        form.phone  || null,
      email:        form.email  || null,
      taxCondition: form.taxCondition,
      logoUrl:      form.logoUrl || null,
    };
    try {
      if (isEditing) {
        await Promise.all([
          companiesService.update(id, payload as UpdateCompanyDTO),
          companiesService.updatePlan(id, form.plan),
          companiesService.updateModules(id, modules),
        ]);
        // Refresh store so CompanySwitcher and other consumers see updated data
        const all = await companiesService.getAll();
        storeSetCompanies(all);
        toast.success('Empresa actualizada');
      } else {
        const created = await companiesService.create(payload as CreateCompanyDTO);
        if (form.plan !== 'PRO') {
          await companiesService.updatePlan(created.id, form.plan);
        }
        if (!(modules.length === 1 && modules[0] === 'ALL')) {
          await companiesService.updateModules(created.id, modules);
        }
        // Refresh store so new company appears in all selectors
        const all = await companiesService.getAll();
        storeSetCompanies(all);
        toast.success('Empresa creada');
        navigate(`/companies/${created.id}`, { replace: true });
        return;
      }
      navigate('/companies');
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [field]: e.target.value }));

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">Cargando…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        className=""
        backTo="/companies"
        title={isEditing ? 'Editar empresa' : 'Nueva empresa'}
      />

      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-5">
        <Input label="Nombre *" value={form.name} onChange={set('name')} required />
        <div className="grid grid-cols-2 gap-4">
          <CuitInput label="CUIT" value={form.cuit} onChange={(raw) => setForm(f => ({ ...f, cuit: raw }))} />
          <Select
            label="Condición IVA"
            value={form.taxCondition}
            onChange={v => setForm(f => ({ ...f, taxCondition: v }))}
            options={TAX_OPTIONS}
          />
        </div>
        <Select
          label="Plan"
          value={form.plan}
          onChange={v => setForm(f => ({ ...f, plan: v as PlanName }))}
          options={PLAN_OPTIONS}
        />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Dirección" value={form.address} onChange={set('address')} />
          <Input label="Ciudad" value={form.city} onChange={set('city')} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Teléfono" value={form.phone} onChange={set('phone')} />
          <Input label="Email" type="email" value={form.email} onChange={set('email')} />
        </div>
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Input
              label="Logo (URL)"
              type="url"
              placeholder="https://…/logo.png"
              value={form.logoUrl}
              onChange={set('logoUrl')}
            />
          </div>
          {form.logoUrl && (
            <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center overflow-hidden flex-shrink-0">
              <img src={form.logoUrl} alt="Logo" className="w-full h-full object-contain" />
            </div>
          )}
        </div>

        <div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Módulos habilitados</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-2">Independientes del plan. Hacé click para activar o desactivar.</p>
          <div className="grid grid-cols-2 gap-2">
            {ALL_MODULE_KEYS.map((key: ModuleKey) => {
              const enabled = moduleIsEnabled(modules, key);
              const { label, description } = MODULE_LABELS[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={enabled}
                  onClick={() => setModules((m) => toggleModuleList(m, key))}
                  className={clsx(
                    'text-left p-3 rounded-lg border text-sm transition-all duration-150',
                    enabled
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-900/10 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                      : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 opacity-60 hover:opacity-100 hover:border-slate-300 dark:hover:border-slate-500'
                  )}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className={enabled ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}>{enabled ? '✓' : '—'}</span>
                    <span className={clsx('font-medium', enabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500')}>{label}</span>
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 ml-4 leading-tight">{description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={() => navigate('/companies')}>Cancelar</Button>
          <Button type="submit" isLoading={isSaving}>{isEditing ? 'Guardar cambios' : 'Crear empresa'}</Button>
        </div>
      </form>
    </div>
  );
}
