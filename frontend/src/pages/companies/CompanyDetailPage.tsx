import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Pencil, CheckCircle2, XCircle, Save, Crown, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import { Button } from '../../components/ui';
import companiesService from '../../services/companies.service';
import type { Company } from '../../types/company.types';
import { MODULE_LABELS, ALL_MODULE_KEYS, OPT_IN_MODULE_KEYS, moduleIsEnabled, type ModuleKey } from '../../types/company.types';
import { formatDate } from '../../utils/formatters';
import {
  PLAN_NAMES, PLAN_LABELS, PLAN_DESCRIPTIONS, PLAN_COLORS,
  PLAN_FEATURE_MATRIX, FEATURE_LABELS, type PlanName,
} from '../../utils/planFeatures';
import { apiErrorMessage } from '../../utils/apiError';
import { PageHeader } from '../../components/shared';

const TAX_LABEL: Record<string, string> = {
  RESPONSABLE_INSCRIPTO: 'Responsable Inscripto',
  MONOTRIBUTISTA:        'Monotributista',
  EXENTO:                'Exento',
};

export default function CompanyDetailPage() {
  const { id }       = useParams<{ id: string }>();
  const [company, setCompany]   = useState<Company | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<PlanName>('PRO');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [togglingModule, setTogglingModule] = useState<ModuleKey | null>(null);

  useEffect(() => {
    if (!id) return;
    companiesService.getById(id)
      .then(c => {
        setCompany(c);
        setSelectedPlan((c.plan as PlanName) ?? 'PRO');
      })
      .catch(() => toast.error('Error al cargar empresa'))
      .finally(() => setIsLoading(false));
  }, [id]);

  const handleToggleModule = async (key: ModuleKey) => {
    if (!id || !company) return;
    const current = company.enabledModules ?? [];
    // 'ALL' no cubre los módulos opt-in, así que al expandirlo hay que dejarlos
    // afuera: si no, tocar cualquier módulo prendería 'imagenes' de rebote.
    const coveredByAll = ALL_MODULE_KEYS.filter((k) => !OPT_IN_MODULE_KEYS.includes(k));
    const expanded: string[] = current.includes('ALL')
      ? [...coveredByAll]
      : current.filter((k) => k !== 'ALL');
    const next = expanded.includes(key)
      ? expanded.filter((k) => k !== key)
      : [...expanded, key];
    // Vuelve a colapsar a 'ALL' sólo si están todos los no-opt-in y ninguno opt-in.
    const finalList = coveredByAll.every((k) => next.includes(k))
      && !next.some((k) => OPT_IN_MODULE_KEYS.includes(k as ModuleKey))
      ? ['ALL']
      : next;

    setTogglingModule(key);
    try {
      await companiesService.updateModules(id, finalList);
      setCompany((prev) => prev ? { ...prev, enabledModules: finalList } : prev);
      toast.success(`Módulo "${MODULE_LABELS[key].label}" ${next.includes(key) ? 'activado' : 'desactivado'}`);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Error al actualizar módulos');
    } finally {
      setTogglingModule(null);
    }
  };

  const handleSavePlan = async () => {
    if (!id) return;
    setIsSavingPlan(true);
    try {
      await companiesService.updatePlan(id, selectedPlan);
      setCompany(prev => prev ? { ...prev, plan: selectedPlan } : prev);
      toast.success(`Plan actualizado a ${PLAN_LABELS[selectedPlan]}`);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Error al actualizar el plan');
    } finally {
      setIsSavingPlan(false);
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">Cargando…</div>;
  }

  if (!company) {
    return <div className="text-center py-16 text-slate-400">Empresa no encontrada</div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        className=""
        backTo="/companies"
        title={
          <span className="inline-flex items-center gap-2">
            {company.name}
            {company.isActive
              ? <CheckCircle2 className="w-5 h-5 text-emerald-500" aria-label="Activa" />
              : <XCircle className="w-5 h-5 text-red-400" aria-label="Inactiva" />}
          </span>
        }
        subtitle={`${company.cuit ? `CUIT ${company.cuit} · ` : ''}${TAX_LABEL[company.taxCondition] ?? company.taxCondition}`}
        actions={
          <Link to={`/companies/${company.id}/edit`}>
            <Button variant="outline" size="sm">
              <Pencil className="w-3.5 h-3.5" />
              Editar datos
            </Button>
          </Link>
        }
      />

      {/* Info card */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Información</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          {company.address && (
            <><dt className="text-slate-400">Dirección</dt><dd className="text-slate-700 dark:text-slate-200">{company.address}</dd></>
          )}
          {company.city && (
            <><dt className="text-slate-400">Ciudad</dt><dd className="text-slate-700 dark:text-slate-200">{company.city}</dd></>
          )}
          {company.phone && (
            <><dt className="text-slate-400">Teléfono</dt><dd className="text-slate-700 dark:text-slate-200">{company.phone}</dd></>
          )}
          {company.email && (
            <><dt className="text-slate-400">Email</dt><dd className="text-slate-700 dark:text-slate-200">{company.email}</dd></>
          )}
          <dt className="text-slate-400">Creada</dt>
          <dd className="text-slate-700 dark:text-slate-200">{formatDate(company.createdAt)}</dd>
        </dl>
      </div>

      {/* Plan card */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-500" />
              Plan de suscripción
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              El plan determina qué funcionalidades avanzadas están disponibles
            </p>
          </div>
          <Button size="sm" onClick={handleSavePlan} isLoading={isSavingPlan} disabled={selectedPlan === (company.plan as PlanName)}>
            <Save className="w-3.5 h-3.5 mr-1.5" />
            Guardar
          </Button>
        </div>

        <div className="p-5">
          {/* Plan selector */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            {PLAN_NAMES.map((plan) => {
              const colors = PLAN_COLORS[plan];
              const isSelected = selectedPlan === plan;
              return (
                <button
                  key={plan}
                  onClick={() => setSelectedPlan(plan)}
                  className={clsx(
                    'p-4 rounded-xl border-2 text-left transition-all',
                    isSelected
                      ? `${colors.bg} ${colors.border} ${colors.text}`
                      : 'border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'
                  )}
                >
                  <p className={clsx('font-bold text-sm', isSelected ? colors.text : 'text-slate-700 dark:text-slate-200')}>
                    {PLAN_LABELS[plan]}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-tight">
                    {PLAN_DESCRIPTIONS[plan]}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Feature matrix */}
          <div className="border border-slate-100 dark:border-slate-700 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  <th className="px-3 py-2 text-left w-1/2">Funcionalidad</th>
                  {PLAN_NAMES.map(p => (
                    <th key={p} className={clsx('px-3 py-2 text-center font-semibold', selectedPlan === p ? PLAN_COLORS[p].text : 'text-slate-400 dark:text-slate-500')}>
                      {PLAN_LABELS[p]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {PLAN_FEATURE_MATRIX.map(({ feature, plans }) => (
                  <tr key={feature} className={clsx(
                    plans.includes(selectedPlan) ? '' : 'opacity-40',
                    'hover:bg-slate-50/50 dark:hover:bg-slate-700/20'
                  )}>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{FEATURE_LABELS[feature]}</td>
                    {PLAN_NAMES.map(p => (
                      <td key={p} className="px-3 py-2 text-center">
                        {plans.includes(p)
                          ? <span className="text-emerald-500 font-bold">✓</span>
                          : <span className="text-slate-200 dark:text-slate-700">—</span>
                        }
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modules card */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-slate-400" />
            Módulos habilitados
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Los módulos se gestionan de forma independiente al plan. Hacé click en cada uno para activarlo o desactivarlo.
          </p>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-2 gap-2">
            {ALL_MODULE_KEYS.map((key) => {
              const enabled = moduleIsEnabled(company?.enabledModules, key);
              const { label, description } = MODULE_LABELS[key];
              const isToggling = togglingModule === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleToggleModule(key)}
                  disabled={isToggling}
                  className={clsx(
                    'text-left p-3 rounded-lg border text-sm transition-all duration-150 disabled:opacity-50',
                    enabled
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-900/10 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                      : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 opacity-60 hover:opacity-100 hover:border-slate-300 dark:hover:border-slate-500'
                  )}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className={enabled ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}>
                      {enabled ? '✓' : '—'}
                    </span>
                    <span className={clsx('font-medium', enabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500')}>
                      {label}
                    </span>
                    {isToggling && <span className="ml-auto text-[11px] text-slate-400">guardando…</span>}
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 ml-4 leading-tight">{description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
