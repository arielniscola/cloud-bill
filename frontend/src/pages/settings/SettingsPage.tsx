import { useState } from 'react';
import { clsx } from 'clsx';
import { Monitor, Building2, Landmark, PackageSearch, LayoutDashboard, AlignJustify, Sun, Moon, Mail, Users, Store, Check, Smartphone, ShieldCheck, Receipt, Tag, Clock, Type, Printer } from 'lucide-react';
import { PageHeader } from '../../components/shared';
import { Card } from '../../components/ui';
import { useUIStore } from '../../stores';
import { NAV_THEMES } from '../../utils/navThemes';
import { usePermissions } from '../../hooks/usePermissions';
import { useFeatures } from '../../hooks/useFeatures';
import type { FeatureKey } from '../../utils/planFeatures';
import AfipSettingsCard from './AfipSettingsCard';
import SmtpSettingsCard from './SmtpSettingsCard';
import BudgetSettingsCard from './BudgetSettingsCard';
import StockSettingsCard from './StockSettingsCard';
import AgroSettingsCard from './AgroSettingsCard';
import PriceSettingsCard from './PriceSettingsCard';
import TimeSurchargeSettingsCard from './TimeSurchargeSettingsCard';
import UppercaseTextsSettingsCard from './UppercaseTextsSettingsCard';
import PrintSettingsCard from './PrintSettingsCard';
import UsersSettingsCard from './UsersSettingsCard';
import CompanySettingsCard from './CompanySettingsCard';
import MercadoPagoSettingsCard from './MercadoPagoSettingsCard';
import PdvSettingsCard from './PdvSettingsCard';
import ApprovalSettingsCard from './ApprovalSettingsCard';

// ── Types ──────────────────────────────────────────────────────────
type Tab = 'general' | 'empresa' | 'operaciones' | 'stock' | 'correo' | 'usuarios' | 'aprobaciones' | 'empresas' | 'pagos';

const ALL_TABS: { id: Tab; label: string; icon: React.ElementType; description: string; superAdminOnly?: boolean; ownerOnly?: boolean; featureKey?: FeatureKey }[] = [
  { id: 'general',     label: 'General',     icon: Monitor,       description: 'Apariencia y preferencias' },
  { id: 'empresa',     label: 'Empresa',     icon: Building2,     description: 'Datos fiscales y ARCA/AFIP' },
  { id: 'operaciones', label: 'Operaciones', icon: Landmark,      description: 'Cobros, precios, recargos, textos e impresión' },
  { id: 'stock',       label: 'Stock',       icon: PackageSearch, description: 'Análisis inteligente', featureKey: 'stock_intelligence' },
  { id: 'pagos',       label: 'Pagos',       icon: Smartphone,    description: 'Integración con MercadoPago y métodos de cobro', featureKey: 'mercadopago' },
  { id: 'correo',      label: 'Correo',      icon: Mail,          description: 'Configuración SMTP para envío de emails' },
  { id: 'usuarios',    label: 'Usuarios',    icon: Users,         description: 'Gestión de usuarios y roles de acceso' },
  { id: 'aprobaciones', label: 'Aprobaciones', icon: ShieldCheck, description: 'Acciones que requieren aprobación del Dueño', ownerOnly: true },
  { id: 'empresas',    label: 'Empresas',    icon: Store,         description: 'Gestión de empresas y puntos de venta', superAdminOnly: true },
];

// ── Sub-components ─────────────────────────────────────────────────
function MenuTypeCard() {
  const { menuType, setMenuType } = useUIStore();

  return (
    <Card>
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Tipo de menú</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
          Elegí cómo querés ver la navegación principal.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={() => setMenuType('sidebar')}
          className={clsx(
            'flex items-start gap-3 p-4 rounded-xl border text-left transition-all duration-150',
            menuType === 'sidebar'
              ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 ring-1 ring-primary-300'
              : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 hover:border-slate-300'
          )}
        >
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0',
            menuType === 'sidebar' ? 'bg-primary-100 dark:bg-primary-900/40' : 'bg-slate-100 dark:bg-slate-600'
          )}>
            <LayoutDashboard className={clsx('w-5 h-5', menuType === 'sidebar' ? 'text-primary-600' : 'text-slate-400 dark:text-slate-400')} />
          </div>
          <div>
            <p className={clsx('text-sm font-medium', menuType === 'sidebar' ? 'text-primary-800 dark:text-primary-400' : 'text-slate-700 dark:text-slate-300')}>
              Sidebar lateral
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Panel fijo o contraíble a la izquierda</p>
          </div>
        </button>

        <button
          onClick={() => setMenuType('navbar')}
          className={clsx(
            'flex items-start gap-3 p-4 rounded-xl border text-left transition-all duration-150',
            menuType === 'navbar'
              ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 ring-1 ring-primary-300'
              : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 hover:border-slate-300'
          )}
        >
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0',
            menuType === 'navbar' ? 'bg-primary-100 dark:bg-primary-900/40' : 'bg-slate-100 dark:bg-slate-600'
          )}>
            <AlignJustify className={clsx('w-5 h-5', menuType === 'navbar' ? 'text-primary-600' : 'text-slate-400 dark:text-slate-400')} />
          </div>
          <div>
            <p className={clsx('text-sm font-medium', menuType === 'navbar' ? 'text-primary-800 dark:text-primary-400' : 'text-slate-700 dark:text-slate-300')}>
              Navbar superior
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Barra horizontal fija en la parte de arriba</p>
          </div>
        </button>
      </div>
    </Card>
  );
}

function NavColorCard() {
  const { navTheme, setNavTheme } = useUIStore();

  return (
    <Card>
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Color de la navegación</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
          Elegí el color del sidebar y la barra superior.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {NAV_THEMES.map((t) => {
          const isActive = navTheme === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setNavTheme(t.key)}
              className={clsx(
                'flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all duration-150',
                isActive
                  ? 'border-primary-400 ring-1 ring-primary-400 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500 bg-white dark:bg-slate-700'
              )}
            >
              {/* Swatch */}
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 shadow-inner"
                style={{ backgroundColor: t.bg }}
              >
                {isActive && <Check className="w-3.5 h-3.5 text-white" />}
              </span>
              <span className={clsx(
                'text-sm font-medium',
                isActive ? 'text-primary-700 dark:text-primary-400' : 'text-slate-700 dark:text-slate-300'
              )}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function DarkModeCard() {
  const { isDarkMode, toggleDarkMode } = useUIStore();

  return (
    <Card>
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Tema de la interfaz</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
          Elegí entre el modo claro u oscuro.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={() => isDarkMode && toggleDarkMode()}
          className={clsx(
            'flex items-start gap-3 p-4 rounded-xl border text-left transition-all duration-150',
            !isDarkMode
              ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 ring-1 ring-primary-300'
              : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 hover:border-slate-300'
          )}
        >
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0',
            !isDarkMode ? 'bg-primary-100 dark:bg-primary-900/40' : 'bg-slate-100 dark:bg-slate-600'
          )}>
            <Sun className={clsx('w-5 h-5', !isDarkMode ? 'text-primary-600' : 'text-slate-400 dark:text-slate-400')} />
          </div>
          <div>
            <p className={clsx('text-sm font-medium', !isDarkMode ? 'text-primary-800 dark:text-primary-400' : 'text-slate-700 dark:text-slate-300')}>
              Modo claro
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Fondo blanco, ideal para ambientes con luz</p>
          </div>
        </button>

        <button
          onClick={() => !isDarkMode && toggleDarkMode()}
          className={clsx(
            'flex items-start gap-3 p-4 rounded-xl border text-left transition-all duration-150',
            isDarkMode
              ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 ring-1 ring-primary-300'
              : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 hover:border-slate-300'
          )}
        >
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0',
            isDarkMode ? 'bg-primary-100 dark:bg-primary-900/40' : 'bg-slate-100 dark:bg-slate-600'
          )}>
            <Moon className={clsx('w-5 h-5', isDarkMode ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400 dark:text-slate-400')} />
          </div>
          <div>
            <p className={clsx('text-sm font-medium', isDarkMode ? 'text-primary-800 dark:text-primary-400' : 'text-slate-700 dark:text-slate-300')}>
              Modo oscuro
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Fondo oscuro, reduce la fatiga visual</p>
          </div>
        </button>
      </div>
    </Card>
  );
}

// ── Operaciones: una sub-pestaña por configuración ─────────────────
type OpsTab = 'cobros' | 'precios' | 'recargo' | 'textos' | 'impresion';

const OPS_TABS: { id: OpsTab; label: string; hint: string; icon: React.ElementType }[] = [
  { id: 'cobros',    label: 'Cobros y facturación', hint: 'Caja, condición fiscal, tipo de factura', icon: Receipt },
  { id: 'precios',   label: 'Precios',              hint: 'Aviso de precio desactualizado',          icon: Tag },
  { id: 'recargo',   label: 'Recargo por horario',  hint: '% extra dentro de una franja',            icon: Clock },
  { id: 'textos',    label: 'Textos en mayúscula',  hint: 'Cómo se guardan los nombres',             icon: Type },
  { id: 'impresion', label: 'Impresión',            hint: 'Formatos, remitos y datos fiscales',      icon: Printer },
];

function OperacionesSettings() {
  const [tab, setTab] = useState<OpsTab>('cobros');

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      <div
        role="tablist"
        aria-orientation="vertical"
        aria-label="Configuración de operaciones"
        className="w-full lg:w-64 flex-shrink-0 flex lg:flex-col gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {OPS_TABS.map(t => {
          const Icon = t.icon;
          const isActive = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t.id)}
              className={clsx(
                'flex items-start gap-3 text-left px-3 py-2.5 rounded-xl border transition-all duration-150 flex-shrink-0 lg:flex-shrink',
                isActive
                  ? 'border-primary-200 dark:border-primary-500/40 bg-primary-50 dark:bg-primary-500/10 text-primary-700 dark:text-primary-300'
                  : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50'
              )}
            >
              <Icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span className="flex flex-col">
                <span className="text-sm font-medium whitespace-nowrap">{t.label}</span>
                <span className="hidden lg:block text-xs text-slate-500 dark:text-slate-400">{t.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="flex-1 min-w-0 w-full max-w-4xl">
        {tab === 'cobros' && <BudgetSettingsCard />}
        {tab === 'precios' && <PriceSettingsCard />}
        {tab === 'recargo' && <TimeSurchargeSettingsCard />}
        {tab === 'textos' && <UppercaseTextsSettingsCard />}
        {tab === 'impresion' && <PrintSettingsCard />}
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────
export default function SettingsPage() {
  const { isSuperAdmin, isOwner, canUseModule } = usePermissions();
  const { hasFeature } = useFeatures();
  const TABS = ALL_TABS.filter(t => {
    if (t.superAdminOnly && !isSuperAdmin) return false;
    if (t.ownerOnly && !isOwner) return false;
    // La pestaña Stock también aloja la config de agroquímicos (módulo, no plan).
    if (t.id === 'stock' && canUseModule('agroquimicos')) return true;
    if (t.featureKey && !hasFeature(t.featureKey)) return false;
    return true;
  });
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const active = TABS.find(t => t.id === activeTab) ?? TABS[0];

  return (
    <div>
      <PageHeader
        title="Configuración"
        subtitle="Ajustá las preferencias de tu cuenta y empresa"
      />

      {/* ── Tab navigation ── */}
      <div className="flex overflow-x-auto gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 mb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 flex-shrink-0',
                isActive
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-white'
              )}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Tab description ── */}
      <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 ml-0.5">{active.description}</p>

      {/* ── Tab content ── */}
      {activeTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 auto-rows-min">
          <MenuTypeCard />
          <DarkModeCard />
          <div className="lg:col-span-2"><NavColorCard /></div>
        </div>
      )}

      {activeTab === 'empresa' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 auto-rows-min">
          <AfipSettingsCard />
          <PdvSettingsCard />
        </div>
      )}

      {activeTab === 'operaciones' && (
        <OperacionesSettings />
      )}

      {activeTab === 'pagos' && (
        <div className="max-w-4xl">
          <MercadoPagoSettingsCard />
        </div>
      )}

      {activeTab === 'correo' && (
        <div className="max-w-4xl">
          <SmtpSettingsCard />
        </div>
      )}

      {activeTab === 'stock' && (
        <div className="max-w-4xl space-y-6">
          {hasFeature('stock_intelligence') && <StockSettingsCard />}
          {canUseModule('agroquimicos') && <AgroSettingsCard />}
        </div>
      )}

      {activeTab === 'usuarios' && <UsersSettingsCard />}
      {activeTab === 'aprobaciones' && (
        <div className="max-w-4xl">
          <ApprovalSettingsCard />
        </div>
      )}
      {activeTab === 'empresas' && <CompanySettingsCard />}
    </div>
  );
}
