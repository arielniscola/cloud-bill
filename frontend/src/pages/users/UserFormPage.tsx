import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Crown, ShieldCheck, ShoppingBag, DollarSign, Truck, Eye as EyeIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import { Button, Input } from '../../components/ui';
import usersService from '../../services/users.service';
import companiesService from '../../services/companies.service';
import type { CreateUserDTO, UpdateUserDTO } from '../../services/users.service';
import type { Company } from '../../types/company.types';
import { usePermissions } from '../../hooks/usePermissions';
import { useAuthStore } from '../../stores';
import { apiErrorMessage } from '../../utils/apiError';
import { PageHeader } from '../../components/shared';

type AssignableRole = 'OWNER' | 'ADMIN' | 'SELLER' | 'FINANCES' | 'PURCHASES' | 'WAREHOUSE_CLERK';

interface RoleCard {
  value: AssignableRole;
  label: string;
  description: string;
  capabilities: string[];
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
}

const ROLE_CARDS: RoleCard[] = [
  {
    value: 'OWNER',
    label: 'Dueño',
    description: 'Acceso total + aprobaciones',
    capabilities: ['Todo lo del Administrador', 'Aprueba anulaciones y devoluciones', 'Configura las acciones protegidas'],
    icon: Crown,
    color: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-300 dark:border-amber-600',
  },
  {
    value: 'ADMIN',
    label: 'Administrador',
    description: 'Acceso completo a la empresa',
    capabilities: ['Ventas y facturación', 'Compras y proveedores', 'Finanzas y cajas', 'Configuración del sistema', 'Gestión de usuarios'],
    icon: ShieldCheck,
    color: 'text-primary-700 dark:text-primary-300',
    bg: 'bg-primary-50 dark:bg-primary-900/20',
    border: 'border-primary-300 dark:border-primary-600',
  },
  {
    value: 'SELLER',
    label: 'Vendedor',
    description: 'Gestión comercial y catálogo',
    capabilities: ['Facturas y presupuestos', 'Clientes y cuentas corrientes', 'Productos y stock', 'Remitos y recibos'],
    icon: ShoppingBag,
    color: 'text-emerald-700 dark:text-emerald-300',
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    border: 'border-emerald-300 dark:border-emerald-600',
  },
  {
    value: 'FINANCES',
    label: 'Finanzas',
    description: 'Reportes y control financiero',
    capabilities: ['Reportes y libro IVA', 'Cajas y bancos', 'Cuentas corrientes (lectura)', 'Compras (lectura)'],
    icon: DollarSign,
    color: 'text-cyan-700 dark:text-cyan-300',
    bg: 'bg-cyan-50 dark:bg-cyan-900/20',
    border: 'border-cyan-300 dark:border-cyan-600',
  },
  {
    value: 'PURCHASES',
    label: 'Compras',
    description: 'Gestión de compras y proveedores',
    capabilities: ['Proveedores y cuentas', 'Órdenes de compra', 'Órdenes de pago', 'Stock (lectura)'],
    icon: Truck,
    color: 'text-orange-700 dark:text-orange-300',
    bg: 'bg-orange-50 dark:bg-orange-900/20',
    border: 'border-orange-300 dark:border-orange-600',
  },
  {
    value: 'WAREHOUSE_CLERK',
    label: 'Depósito',
    description: 'Remitos, recepción de mercadería y consulta de stock',
    capabilities: ['Ver inventario y almacenes', 'Ver facturas y remitos', 'Ver órdenes', 'Sin modificaciones'],
    icon: EyeIcon,
    color: 'text-slate-600 dark:text-slate-400',
    bg: 'bg-slate-50 dark:bg-slate-700/50',
    border: 'border-slate-300 dark:border-slate-600',
  },
];

export default function UserFormPage() {
  const navigate       = useNavigate();
  const { id }         = useParams<{ id: string }>();
  const isEditing      = !!id;
  const { isSuperAdmin } = usePermissions();
  const { user: me }   = useAuthStore();

  const [form, setForm] = useState({
    name: '', username: '', email: '', password: '',
    role: 'SELLER' as AssignableRole,
    companyId: '',
  });
  const [companies, setCompanies]   = useState<Company[]>([]);
  const [showPass, setShowPass]     = useState(false);
  const [isLoading, setIsLoading]   = useState(false);
  const [isSaving, setIsSaving]     = useState(false);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      try {
        if (isSuperAdmin) {
          const all = await companiesService.getAll();
          setCompanies(all);
          if (!isEditing) setForm(f => ({ ...f, companyId: all[0]?.id ?? '' }));
        } else {
          // ADMIN: companyId comes from their own token (via auth)
          const companyData = localStorage.getItem('cloud-bill-company');
          let activeId = '';
          if (companyData) {
            try { activeId = JSON.parse(companyData)?.state?.activeCompanyId ?? ''; } catch { /* */ }
          }
          setForm(f => ({ ...f, companyId: activeId || me?.companyId || '' }));
        }

        if (isEditing) {
          const allUsers = await usersService.getAll();
          const user = allUsers.find(u => u.id === id);
          if (user) {
            setForm(f => ({
              ...f,
              name:      user.name,
              username:  user.username,
              email:     '',
              password:  '',
              role:      user.role,
              companyId: user.companyId ?? f.companyId,
            }));
          }
        }
      } catch {
        toast.error('Error al cargar datos');
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, [id, isEditing, isSuperAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing && !form.password) { toast.error('La contraseña es requerida'); return; }
    setIsSaving(true);
    try {
      if (isEditing) {
        const payload: UpdateUserDTO = { name: form.name, username: form.username, role: form.role };
        if (form.email) payload.email = form.email;
        if (isSuperAdmin && form.companyId) payload.companyId = form.companyId;
        await usersService.update(id!, payload);
        toast.success('Usuario actualizado');
      } else {
        await usersService.create({
          name: form.name, username: form.username, password: form.password,
          role: form.role, companyId: form.companyId,
          ...(form.email ? { email: form.email } : {}),
        } as CreateUserDTO);
        toast.success('Usuario creado');
      }
      navigate('/users');
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-slate-400">Cargando…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <PageHeader
        className=""
        backTo="/users"
        title={isEditing ? 'Editar usuario' : 'Nuevo usuario'}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic info */}
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Datos del usuario</h2>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Nombre completo *"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Nombre de usuario *"
              value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value.trim() }))}
              placeholder="Sin espacios"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={isEditing ? 'Email (dejar vacío para no cambiar)' : 'Email (opcional)'}
              type="email"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            />
            {!isEditing && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Contraseña *
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    className="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 pr-10"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    minLength={8}
                    required
                  />
                  <button type="button" onClick={() => setShowPass(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-slate-400 mt-1">Mínimo 8 caracteres</p>
              </div>
            )}
          </div>

          {/* Company selector — SUPER_ADMIN only */}
          {isSuperAdmin && companies.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Empresa *
              </label>
              <select
                value={form.companyId}
                onChange={e => setForm(f => ({ ...f, companyId: e.target.value }))}
                className="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                required
              >
                <option value="">Seleccioná una empresa</option>
                {companies.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Role selector */}
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">Rol y permisos</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ROLE_CARDS.map(card => {
              const isSelected = form.role === card.value;
              const Icon = card.icon;
              return (
                <button
                  key={card.value}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, role: card.value }))}
                  className={clsx(
                    'text-left p-4 rounded-xl border-2 transition-all',
                    isSelected
                      ? `${card.bg} ${card.border}`
                      : 'border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500 bg-white dark:bg-slate-800'
                  )}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <div className={clsx('p-1.5 rounded-lg', isSelected ? card.bg : 'bg-slate-100 dark:bg-slate-700')}>
                      <Icon className={clsx('w-4 h-4', isSelected ? card.color : 'text-slate-400 dark:text-slate-500')} />
                    </div>
                    <div>
                      <p className={clsx('text-sm font-semibold', isSelected ? card.color : 'text-slate-700 dark:text-slate-200')}>
                        {card.label}
                      </p>
                    </div>
                    {isSelected && (
                      <span className={clsx('ml-auto text-xs font-bold', card.color)}>✓</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mb-2 leading-tight">{card.description}</p>
                  <ul className="space-y-0.5">
                    {card.capabilities.map(cap => (
                      <li key={cap} className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className={clsx('w-1 h-1 rounded-full flex-shrink-0', isSelected ? card.color.replace('text-', 'bg-') : 'bg-slate-300 dark:bg-slate-600')} />
                        {cap}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/users')}>Cancelar</Button>
          <Button type="submit" isLoading={isSaving}>
            {isEditing ? 'Guardar cambios' : 'Crear usuario'}
          </Button>
        </div>
      </form>
    </div>
  );
}
