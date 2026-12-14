import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  Tag, Layers, DollarSign, FileText,
  Power, Barcode, Boxes,
} from 'lucide-react';
import { Button, Input, Select, Textarea, Card } from '../../components/ui';
import { SupplierSearchSelect, PageHeader, ToxicBandBadge } from '../../components/shared';
import {
  productsService,
  rubrosService,
  brandsService,
  categoriesService,
  productCustomFieldsService,
  suppliersService,
} from '../../services';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import type { Rubro, Brand, Category, Supplier } from '../../types';
import type { ProductCustomField } from '../../types/product-custom-field.types';
import ProductCustomFieldsSection from './ProductCustomFieldsSection';
import ProductVariantsSection from './ProductVariantsSection';
import ProductImageSection from './ProductImageSection';
import ProductPriceHistorySection from './ProductPriceHistorySection';
import { usePermissions } from '../../hooks/usePermissions';
import { useAgro } from '../../hooks/useAgro';
import { TOXIC_BANDS } from '../../types/agro.types';
import { useExchangeRate } from '../../hooks/useExchangeRate';

// ── Constants ────────────────────────────────────────────────────
const UNIT_OPTIONS = [
  { value: '', label: 'Sin unidad' },
  { value: 'UN', label: 'UN — Unidad' },
  { value: 'KG', label: 'KG — Kilogramo' },
  { value: 'GR', label: 'GR — Gramo' },
  { value: 'LT', label: 'LT — Litro' },
  { value: 'ML', label: 'ML — Mililitro' },
  { value: 'MT', label: 'MT — Metro' },
  { value: 'CM', label: 'CM — Centímetro' },
  { value: 'M2', label: 'M2 — Metro cuadrado' },
  { value: 'CJ', label: 'CJ — Caja' },
  { value: 'BL', label: 'BL — Bulto' },
];

const COMMON_IVA = [0, 10.5, 21, 27];

// ── Schema ───────────────────────────────────────────────────────
const productSchema = z.object({
  sku: z.string().min(1, 'El SKU es requerido'),
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  description: z.string().optional().nullable(),
  rubroId: z.string().optional().nullable(),
  brandId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  unit: z.string().optional().nullable(),
  internalNotes: z.string().optional().nullable(),
  cost: z.coerce.number().min(0, 'El costo debe ser ≥ 0'),
  price: z.coerce.number().min(0, 'El precio debe ser ≥ 0'),
  salePriceUSD: z.coerce.number().min(0).optional().nullable(),
  costUSD: z.coerce.number().min(0).optional().nullable(),
  costUsdRate: z.coerce.number().min(0).optional().nullable(),
  taxRate: z.coerce.number().min(0).max(100).default(21),
  trackStock: z.boolean(),
  trackLots: z.boolean().optional(),
  toxicBand: z.string().nullable().optional(),
  isActive: z.boolean(),
});

type ProductFormData = z.output<typeof productSchema>;

// ── Section header ───────────────────────────────────────────────
function SectionHeader({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
      {icon}
      {label}
    </div>
  );
}

// ── IVA quick selector ───────────────────────────────────────────
function IvaSelector({
  value,
  onChange,
  error,
}: {
  value: number;
  onChange: (v: number) => void;
  error?: string;
}) {
  const isCustom = !COMMON_IVA.includes(value);

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">IVA</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {COMMON_IVA.map((rate) => (
          <button
            key={rate}
            type="button"
            onClick={() => onChange(rate)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 ${
              value === rate && !isCustom
                ? 'bg-primary-600 border-primary-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-primary-300 hover:text-primary-600 dark:hover:border-primary-500 dark:hover:text-primary-400'
            }`}
          >
            {rate}%
          </button>
        ))}
        <button
          type="button"
          onClick={() => { if (!isCustom) onChange(0); }}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 ${
            isCustom
              ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400'
              : 'bg-white dark:bg-slate-700 border-dashed border-slate-300 dark:border-slate-600 text-slate-400 dark:text-slate-500 hover:border-slate-400 dark:hover:border-slate-500'
          }`}
        >
          Otro
        </button>
      </div>
      {isCustom && (
        <div className="flex items-center gap-2 max-w-[140px]">
          <input
            type="number"
            step="0.01"
            min="0"
            max="100"
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-amber-300 dark:border-amber-700 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400"
            placeholder="Ej: 5"
          />
          <span className="text-sm text-slate-500 dark:text-slate-400 flex-shrink-0">%</span>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-500 dark:text-red-400">{error}</p>}
    </div>
  );
}

// Margen sobre el precio de venta sin IVA: precio = costo / (1 − margen).
// Un margen de 100% o más no tiene precio posible.
const priceFromMarginPct = (cost: number, m: number) => Math.round((cost / (1 - m / 100)) * 100) / 100;
const marginPctOf = (cost: number, price: number) => ((price - cost) / price) * 100;

// Margen con hasta 2 decimales, sin ceros de más (30 → "30", 33.5 → "33.5").
const formatMarginPct = (m: number) => String(Math.round(m * 100) / 100);

// ── Price preview card ───────────────────────────────────────────
function PricePreview({ cost, price, taxRate }: { cost: number; price: number; taxRate: number }) {
  const margin = price > 0 && cost >= 0 ? price - cost : null;
  // Margen SOBRE EL PRECIO DE VENTA SIN IVA (criterio de todo el sistema):
  // costo 70 / precio 100 → 30%. Mismo cálculo que el input "Margen".
  const marginPct = margin !== null && price > 0 ? (margin / price) * 100 : null;
  const pvpFinal = price * (1 + taxRate / 100);

  const marginColor =
    marginPct === null ? 'text-slate-400 dark:text-slate-500'
    : marginPct < 0 ? 'text-red-600 dark:text-red-400'
    : marginPct < 20 ? 'text-amber-600 dark:text-amber-400'
    : marginPct < 40 ? 'text-blue-600 dark:text-blue-400'
    : 'text-emerald-600 dark:text-emerald-400';

  if (!price && !cost) return null;

  return (
    <div className="bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl p-4 grid grid-cols-3 gap-4 text-center">
      <div>
        <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Margen $</p>
        <p className={`text-sm font-bold ${marginColor}`}>
          {margin !== null ? formatCurrency(margin) : '—'}
        </p>
      </div>
      <div>
        <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Margen %</p>
        <p className={`text-sm font-bold ${marginColor}`}>
          {marginPct !== null ? `${formatMarginPct(marginPct)}%` : '—'}
        </p>
      </div>
      <div>
        <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">PVP + IVA</p>
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
          {price > 0 ? formatCurrency(pvpFinal) : '—'}
        </p>
      </div>
    </div>
  );
}

// ── Active toggle ────────────────────────────────────────────────
function ActiveToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all duration-150 select-none ${
      checked ? 'bg-emerald-50/70 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800' : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'
    }`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
        checked ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-400 dark:text-slate-500'
      }`}>
        <Power className="w-4 h-4" />
      </div>
      <div className="flex-1">
        <p className={`text-sm font-medium leading-none ${checked ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-300'}`}>
          Producto activo
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-none">
          Solo los productos activos aparecen en facturas, remitos y compras.
        </p>
      </div>
      <div
        className={`relative flex-shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-600'}`}
        style={{ width: 40, height: 22 }}
      >
        <span className={`absolute top-[3px] w-[16px] h-[16px] bg-white rounded-full shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`} />
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    </label>
  );
}

// ── Track stock toggle ───────────────────────────────────────────
function TrackStockToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all duration-150 select-none ${
      checked ? 'bg-primary-50/70 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800' : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'
    }`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
        checked ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-400 dark:text-slate-500'
      }`}>
        <Boxes className="w-4 h-4" />
      </div>
      <div className="flex-1">
        <p className={`text-sm font-medium leading-none ${checked ? 'text-primary-800 dark:text-primary-300' : 'text-slate-600 dark:text-slate-300'}`}>
          Controla stock
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 leading-snug">
          {checked
            ? 'Se descuenta y valida inventario al facturar, remitir y comprar.'
            : 'Producto no inventariado (servicios, mano de obra): no genera ni valida stock.'}
        </p>
      </div>
      <div
        className={`relative flex-shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-primary-500' : 'bg-slate-200 dark:bg-slate-600'}`}
        style={{ width: 40, height: 22 }}
      >
        <span className={`absolute top-[3px] w-[16px] h-[16px] bg-white rounded-full shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`} />
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    </label>
  );
}

function ToxicBandSelector({
  value, onChange, requiresLot,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  requiresLot: (band: string) => boolean;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Banda toxicológica (SENASA)</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
            !value
              ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
              : 'border-slate-200 dark:border-slate-600 text-slate-500 hover:border-slate-300'
          }`}
        >
          Sin banda
        </button>
        {TOXIC_BANDS.map((b) => (
          <button
            key={b.code}
            type="button"
            title={b.description}
            onClick={() => onChange(b.code)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border-2 transition-all ${
              value === b.code ? 'border-slate-800 dark:border-white shadow-sm' : 'border-transparent opacity-70 hover:opacity-100'
            }`}
          >
            <ToxicBandBadge band={b.code} />
            {requiresLot(b.code) && <span className="text-[10px] text-slate-500 dark:text-slate-400">lote obl.</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function TrackLotsToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all duration-150 select-none ${
      checked ? 'bg-primary-50/70 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800' : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'
    }`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
        checked ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-400 dark:text-slate-500'
      }`}>
        <Layers className="w-4 h-4" />
      </div>
      <div className="flex-1">
        <p className={`text-sm font-medium leading-none ${checked ? 'text-primary-800 dark:text-primary-300' : 'text-slate-600 dark:text-slate-300'}`}>
          Maneja lotes y vencimientos
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 leading-snug">
          {checked
            ? 'Cada ingreso lleva lote y vencimiento; al vender se elige de qué lote sale.'
            : 'El stock se lleva como una sola cantidad, sin lotes.'}
        </p>
      </div>
      <div
        className={`relative flex-shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-primary-500' : 'bg-slate-200 dark:bg-slate-600'}`}
        style={{ width: 40, height: 22 }}
      >
        <span className={`absolute top-[3px] w-[16px] h-[16px] bg-white rounded-full shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`} />
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
    </label>
  );
}

// ── Skeleton ─────────────────────────────────────────────────────
function FormSkeleton() {
  return (
    <Card className="max-w-7xl animate-pulse">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-8">
        <div className="lg:col-span-7 space-y-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="space-y-3">
              <div className="h-3 w-32 bg-slate-100 dark:bg-slate-700 rounded" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
                <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-5 space-y-8 lg:pl-8 lg:border-l lg:border-slate-100 lg:dark:border-slate-700">
          <div className="space-y-3">
            <div className="h-3 w-24 bg-slate-100 dark:bg-slate-700 rounded" />
            <div className="grid grid-cols-3 gap-4">
              <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
              <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
              <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
            </div>
            <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
            <div className="h-24 bg-slate-100 dark:bg-slate-700 rounded-xl" />
          </div>
          <div className="h-16 bg-slate-100 dark:bg-slate-700 rounded-xl" />
        </div>
      </div>
      <div className="flex gap-3 pt-6 mt-8 border-t border-slate-100 dark:border-slate-700">
        <div className="h-9 w-36 bg-slate-100 dark:bg-slate-700 rounded-lg" />
        <div className="h-9 w-24 bg-slate-100 dark:bg-slate-700 rounded-lg" />
      </div>
    </Card>
  );
}

// ── Main component ───────────────────────────────────────────────
export default function ProductFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditing = !!id;
  const { isModuleEnabled, canUseModule } = usePermissions();
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(isEditing);
  const [rubros, setRubros] = useState<Rubro[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [customFields, setCustomFields] = useState<ProductCustomField[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [customFieldErrors, setCustomFieldErrors] = useState<Record<string, string | undefined>>({});
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema) as any,
    defaultValues: { taxRate: 21, trackStock: true, trackLots: false, isActive: true },
  });

  const rubroId = watch('rubroId') || '';
  const brandId    = watch('brandId')    || '';
  const categoryId    = watch('categoryId')    || '';
  const supplierId = watch('supplierId') || '';
  const unit       = watch('unit')       || '';
  const taxRate    = watch('taxRate')    ?? 21;
  const cost       = watch('cost')        ?? 0;
  const costUSD    = Number(watch('costUSD') ?? 0);
  const price      = watch('price')       ?? 0;
  const isActiveVal = watch('isActive');
  const trackStockVal = watch('trackStock');
  const trackLotsVal = watch('trackLots');
  const toxicBandVal = watch('toxicBand');
  const agro = useAgro();
  const strictBand = agro.bandRequiresLot(toxicBandVal);

  // Costo en USD: costo en pesos = USD × cotización. La cotización se propone
  // con el dólar del día pero es editable; editar el costo en pesos recalcula
  // la cotización implícita. Se guardan los tres tal cual (ver applyUsdCost).
  const { rate: usdRate } = useExchangeRate();
  const costUsdRate = Number(watch('costUsdRate') ?? 0);
  const hasCostUSD = costUSD > 0;
  const costFromUsd = (usd: number, rate: number) => {
    if (usd > 0 && rate > 0) setValue('cost', Math.round(usd * rate * 100) / 100, { shouldValidate: true });
  };
  const onCostUsdChange = (usd: number) => {
    let rate = Number(getValues('costUsdRate')) || 0;
    if (usd > 0 && !(rate > 0) && usdRate) { rate = usdRate; setValue('costUsdRate', usdRate); }
    costFromUsd(usd, rate);
  };
  const onCostArsChange = (ars: number) => {
    const usd = Number(getValues('costUSD')) || 0;
    if (usd > 0 && ars > 0) setValue('costUsdRate', Math.round((ars / usd) * 10000) / 10000);
  };
  const applyDayRate = () => {
    if (!usdRate) return;
    setValue('costUsdRate', usdRate);
    costFromUsd(costUSD, usdRate);
  };

  // Derived margin state — not saved, just a calculation helper
  const [marginPct, setMarginPct] = useState<string>('');
  // Precio que calculó el propio input de margen. Cuando el precio cambia por
  // eso no se recalcula el margen: el precio está redondeado a centavos y el
  // margen recalculado no da exacto lo tipeado (costo 1,23 con 17% → 1,48 → 16,89%),
  // así que pisaba el input mientras se escribía.
  const priceFromMargin = useRef<number | null>(null);
  // El último que tocó el usuario entre margen y precio. Si fue el margen y
  // después cambia el costo, se mantiene el margen y se recalcula el precio.
  const lastEdited = useRef<'margin' | 'price' | null>(null);
  const prevCost = useRef<number>(Number(cost));

  // Sync margin display when cost/price change externally
  useEffect(() => {
    const c = Number(cost);
    const p = Number(price);
    const costChanged = c !== prevCost.current;
    prevCost.current = c;
    const m = parseFloat(marginPct);
    if (costChanged && lastEdited.current === 'margin' && c > 0 && !isNaN(m) && m >= 0 && m < 100) {
      const next = priceFromMarginPct(c, m);
      if (Math.abs(next - p) >= 0.005) {
        priceFromMargin.current = next;
        setValue('price', next, { shouldValidate: true });
      }
      return;
    }
    if (priceFromMargin.current !== null && Math.abs(p - priceFromMargin.current) < 0.005) return;
    priceFromMargin.current = null;
    if (c > 0 && p > 0) {
      setMarginPct(formatMarginPct(marginPctOf(c, p)));
    } else {
      setMarginPct('');
    }
  // marginPct y setValue fuera a propósito: solo reacciona a cambios de costo o precio.
  }, [cost, price]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load dropdowns
  useEffect(() => {
    Promise.all([
      rubrosService.getAll(),
      brandsService.getAll(),
      categoriesService.getAll(),
      productCustomFieldsService.getAll(true),
      suppliersService.getAll({ limit: 500, isActive: true }),
    ])
      .then(([cats, brnds, rbrs, fields, sups]) => {
        setRubros(cats);
        setBrands(brnds.filter((b) => b.isActive));
        setCategories((rbrs as Category[]).filter((r) => r.isActive));
        setCustomFields(fields);
        setSuppliers(sups.data);
      })
      .catch(() => {});
  }, []);

  // Load product when editing
  useEffect(() => {
    if (!isEditing) return;
    const fetch = async () => {
      try {
        const p = await productsService.getById(id);
        setValue('sku',           p.sku);
        setValue('name',          p.name);
        setValue('description',   p.description);
        setValue('rubroId',    p.rubroId);
        setValue('brandId',       p.brandId);
        setValue('categoryId',       (p as any).categoryId ?? null);
        setValue('supplierId',    p.supplierId ?? null);
        setValue('barcode',       p.barcode);
        setValue('unit',          p.unit);
        setValue('internalNotes', p.internalNotes);
        setValue('cost',          p.cost);
        setValue('price',         p.price);
        setValue('salePriceUSD',  p.salePriceUSD ?? null);
        setValue('costUSD',       p.costUSD != null ? Number(p.costUSD) : null);
        setValue('costUsdRate',   p.costUsdRate != null ? Number(p.costUsdRate) : null);
        setValue('taxRate',       p.taxRate);
        setValue('trackStock',    p.trackStock ?? true);
        setValue('trackLots',     p.trackLots === true);
        setValue('toxicBand',     p.toxicBand ?? null);
        setValue('isActive',      p.isActive);
        setImageUrl(p.imageUrl ?? null);
        if (p.customFieldValues && p.customFieldValues.length > 0) {
          const map: Record<string, string> = {};
          for (const cv of p.customFieldValues) {
            map[cv.fieldId] = cv.value ?? '';
          }
          setCustomFieldValues(map);
        }
      } catch {
        toast.error('Error al cargar producto');
        navigate('/products');
      } finally {
        setIsFetching(false);
      }
    };
    fetch();
  }, [id, isEditing, setValue, navigate]);

  const onSubmit = async (data: ProductFormData) => {
    const cfErrors: Record<string, string | undefined> = {};
    for (const f of customFields) {
      if (!f.isRequired) continue;
      const v = customFieldValues[f.id];
      if (v === undefined || v === null || v === '' || (f.type === 'BOOLEAN' && v !== 'true')) {
        cfErrors[f.id] = `Este campo es requerido`;
      }
    }
    if (Object.keys(cfErrors).length > 0) {
      setCustomFieldErrors(cfErrors);
      toast.error('Completá los campos personalizados requeridos');
      return;
    }
    setCustomFieldErrors({});

    const customFieldsPayload = customFields
      .map((f) => ({ fieldId: f.id, value: customFieldValues[f.id] ?? '' }))
      .filter((cf) => cf.value !== undefined);

    setIsLoading(true);
    try {
      const payload = {
        ...data,
        rubroId:    data.rubroId    || null,
        brandId:       data.brandId       || null,
        categoryId:       data.categoryId       || null,
        supplierId:    data.supplierId    || null,
        barcode:       data.barcode       || null,
        unit:          data.unit          || null,
        internalNotes: data.internalNotes || null,
        salePriceUSD:  data.salePriceUSD  != null && data.salePriceUSD > 0 ? data.salePriceUSD : null,
        costUSD:       data.costUSD       != null && data.costUSD > 0 ? data.costUSD : null,
        costUsdRate:   data.costUSD != null && data.costUSD > 0 && data.costUsdRate != null && data.costUsdRate > 0
          ? data.costUsdRate : null,
        // Sin inventario no hay lotes. Una banda que exige lote fuerza las dos cosas.
        trackStock:    strictBand ? true : data.trackStock,
        trackLots:     strictBand ? true : data.trackStock ? data.trackLots === true : false,
        ...(agro.enabled ? { toxicBand: data.toxicBand || null } : {}),
        customFields:  customFieldsPayload,
      };
      if (isEditing) {
        await productsService.update(id, payload);
        toast.success('Producto actualizado');
      } else {
        await productsService.create(payload);
        toast.success('Producto creado');
      }
      navigate('/products');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Error al guardar producto');
    } finally {
      setIsLoading(false);
    }
  };

  const rubroOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [{ value: '', label: 'Sin rubro' }];
    const roots = rubros.filter((c) => !c.parentId);
    for (const root of roots) {
      opts.push({ value: root.id, label: root.name });
      for (const child of root.children ?? []) {
        opts.push({ value: child.id, label: `\u00A0\u00A0└ ${child.name}` });
      }
    }
    return opts;
  }, [rubros]);

  const brandOptions = useMemo(() => [
    { value: '', label: 'Sin marca' },
    ...brands.map((b) => ({ value: b.id, label: b.name })),
  ], [brands]);

  const categoryOptions = useMemo(() => [
    { value: '', label: 'Sin categoría' },
    ...categories.map((r) => ({ value: r.id, label: r.name })),
  ], [categories]);

  const selectedCategory = useMemo(
    () => categories.find((r) => r.id === categoryId) ?? null,
    [categories, categoryId],
  );
  const variantsModuleEnabled = isModuleEnabled('variantes');
  const variantsCategoryEnabled  = !!selectedCategory?.allowsVariants;
  const variantsEnabled       = variantsModuleEnabled && variantsCategoryEnabled;
  const variantsDisabledReason = !variantsModuleEnabled
    ? 'El módulo de variantes no está habilitado para esta empresa.'
    : !selectedCategory
    ? 'Asigná una categoría al producto para habilitar variantes.'
    : !variantsCategoryEnabled
    ? `La categoría "${selectedCategory.name}" no admite variantes. Activá "Admite variantes" en la categoría.`
    : undefined;

  if (isFetching) {
    return (
      <div>
        <PageHeader title={isEditing ? 'Editar Producto' : 'Nuevo Producto'} backTo="/products" />
        <FormSkeleton />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={isEditing ? 'Editar Producto' : 'Nuevo Producto'}
        backTo="/products"
      />

      <Card className="max-w-7xl">
        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-8">

            {/* ─────────── LEFT COLUMN — datos del producto ─────────── */}
            <div className="lg:col-span-7 space-y-8">

              {/* ── Identificación ── */}
              <div className="space-y-4">
                <SectionHeader icon={<Tag className="w-3.5 h-3.5" />} label="Identificación" />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">SKU *</label>
                    <input
                      type="text"
                      placeholder="Ej: PROD-001"
                      {...register('sku')}
                      autoFocus={!isEditing}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 transition-[border-color,box-shadow] duration-150"
                    />
                    {errors.sku && <p className="mt-1 text-xs text-red-500 dark:text-red-400">{errors.sku.message}</p>}
                  </div>
                  <Input
                    label="Nombre *"
                    placeholder="Nombre del producto"
                    {...register('name')}
                    error={errors.name?.message}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <Barcode className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      Código de barras
                    </label>
                    <input
                      type="text"
                      placeholder="7790001234567"
                      {...register('barcode')}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 transition-[border-color,box-shadow] duration-150"
                    />
                  </div>
                  <Select
                    label="Unidad de medida"
                    options={UNIT_OPTIONS}
                    value={unit}
                    onChange={(v) => setValue('unit', v || null)}
                  />
                </div>
              </div>

              {/* ── Clasificación ── */}
              <div className="space-y-4">
                <SectionHeader icon={<Layers className="w-3.5 h-3.5" />} label="Clasificación" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Select
                    label="Rubro"
                    options={rubroOptions}
                    value={rubroId}
                    onChange={(v) => setValue('rubroId', v || null)}
                  />
                  <Select
                    label="Marca"
                    options={brandOptions}
                    value={brandId}
                    onChange={(v) => setValue('brandId', v || null)}
                  />
                  <Select
                    label="Categoría"
                    options={categoryOptions}
                    value={categoryId}
                    onChange={(v) => setValue('categoryId', v || null)}
                  />
                  <SupplierSearchSelect
                    label="Proveedor"
                    suppliers={suppliers}
                    value={supplierId ?? ''}
                    onChange={(v) => setValue('supplierId', v || null)}
                    clearLabel="Sin proveedor"
                    serverSearch
                  />
                </div>
              </div>

              {/* ── Descripción ── */}
              <div className="space-y-4">
                <SectionHeader icon={<FileText className="w-3.5 h-3.5" />} label="Descripción" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Textarea
                    label="Descripción comercial"
                    placeholder="Descripción visible en facturas y remitos"
                    rows={4}
                    {...register('description')}
                    error={errors.description?.message}
                  />
                  <Textarea
                    label="Notas internas"
                    placeholder="Notas visibles solo en el sistema (proveedor preferido, observaciones de stock…)"
                    rows={4}
                    {...register('internalNotes')}
                    error={errors.internalNotes?.message}
                  />
                </div>
              </div>

              {/* ── Imagen (módulo activable por empresa) ── */}
              {canUseModule('imagenes') && (
                <ProductImageSection
                  productId={id ?? null}
                  imageUrl={imageUrl}
                  onChange={setImageUrl}
                />
              )}

              {/* ── Campos personalizados ── */}
              <ProductCustomFieldsSection
                fields={customFields}
                values={customFieldValues}
                onChange={(fieldId, value) => {
                  setCustomFieldValues((prev) => ({ ...prev, [fieldId]: value }));
                  if (customFieldErrors[fieldId]) {
                    setCustomFieldErrors((prev) => ({ ...prev, [fieldId]: undefined }));
                  }
                }}
                errors={customFieldErrors}
              />

              {/* ── Variantes (talles, colores) ── */}
              {(variantsEnabled || (variantsModuleEnabled && selectedCategory && !variantsCategoryEnabled)) && (
                <ProductVariantsSection
                  productId={id ?? null}
                  enabled={variantsEnabled}
                  disabledReason={variantsDisabledReason}
                />
              )}
            </div>

            {/* ─────────── RIGHT COLUMN — precios + estado ─────────── */}
            <div className="lg:col-span-5 space-y-8 lg:pl-8 lg:border-l lg:border-slate-100 lg:dark:border-slate-700">

              {/* ── Precios ── */}
              <div className="space-y-4">
                <SectionHeader icon={<DollarSign className="w-3.5 h-3.5" />} label="Precios" />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Costo *"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    {...register('cost', { onChange: (e) => onCostArsChange(Number(e.target.value)) })}
                    error={errors.cost?.message}
                    hint={
                      hasCostUSD && costUsdRate > 0
                        ? `USD ${formatNumber(costUSD, 2)} × $${formatNumber(costUsdRate, 2)}`
                        : 'Precio de compra'
                    }
                  />
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Margen
                    </label>
                    <div className="relative">
                      {/* Sin min/max/step: es un campo auxiliar (no se guarda) y el
                          form no tiene noValidate, así que un margen calculado
                          negativo o de 100 % bloqueaba el guardado del producto. */}
                      <input
                        type="number"
                        step="any"
                        placeholder="0.00"
                        value={marginPct}
                        onChange={(e) => {
                          const m = e.target.value;
                          lastEdited.current = 'margin';
                          setMarginPct(m);
                          const c = Number(cost);
                          const mNum = parseFloat(m);
                          if (c > 0 && !isNaN(mNum) && mNum >= 0 && mNum < 100) {
                            const p = priceFromMarginPct(c, mNum);
                            priceFromMargin.current = p;
                            setValue('price', p, { shouldValidate: true });
                          }
                        }}
                        className="w-full px-3 py-2 pr-8 text-sm border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400 transition-[border-color,box-shadow] duration-150"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500 pointer-events-none">%</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                      {parseFloat(marginPct) >= 100 ? 'Debe ser menor a 100%' : 'Sobre el precio de venta sin IVA'}
                    </p>
                  </div>
                  <Input
                    label="Precio venta *"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    {...register('price', { onChange: () => { lastEdited.current = 'price'; } })}
                    error={errors.price?.message}
                    hint="Sin IVA"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Costo en USD (opcional)"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    {...register('costUSD', { onChange: (e) => onCostUsdChange(Number(e.target.value)) })}
                    error={errors.costUSD?.message}
                    hint="Costo en pesos = USD × cotización"
                  />
                  <Input
                    label="Precio en USD (opcional)"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    {...register('salePriceUSD')}
                    error={errors.salePriceUSD?.message}
                    hint="Se usa en presupuestos en dólares"
                  />
                </div>

                {hasCostUSD && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Cotización del costo"
                      type="number"
                      step="0.0001"
                      min="0"
                      placeholder="0.00"
                      {...register('costUsdRate', { onChange: (e) => costFromUsd(costUSD, Number(e.target.value)) })}
                      hint={usdRate != null && costUsdRate > 0 && Math.abs(costUsdRate - usdRate) >= 0.01
                        ? `Distinta al dólar del día ($${formatNumber(usdRate, 2)})`
                        : 'Editable: pesos por dólar'}
                    />
                    {usdRate != null && (
                      <div className="sm:pt-7">
                        <Button type="button" variant="outline" size="sm" onClick={applyDayRate}
                          disabled={Math.abs(costUsdRate - usdRate) < 0.01}>
                          Usar dólar del día (${formatNumber(usdRate, 2)})
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                <IvaSelector
                  value={Number(taxRate)}
                  onChange={(v) => setValue('taxRate', v)}
                  error={errors.taxRate?.message}
                />

                <PricePreview cost={Number(cost)} price={Number(price)} taxRate={Number(taxRate)} />
              </div>

              {/* ── Banda toxicológica (módulo agroquímicos) ── */}
              {agro.enabled && (
                <ToxicBandSelector
                  value={toxicBandVal ?? null}
                  onChange={(v) => setValue('toxicBand', v, { shouldDirty: true })}
                  requiresLot={agro.bandRequiresLot}
                />
              )}

              {/* ── Inventario ── */}
              {strictBand ? (
                <div className="flex items-start gap-3 p-4 rounded-xl border bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800">
                  <Layers className="w-4 h-4 mt-0.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                  <p className="text-xs text-amber-800 dark:text-amber-300 leading-snug">
                    La banda elegida exige lote y vencimiento: el producto controla stock y maneja lotes, y cada
                    ingreso tiene que traer número de lote y vencimiento. El stock que ya tenga queda en el lote S/L.
                  </p>
                </div>
              ) : (
              <>
              <TrackStockToggle
                checked={trackStockVal}
                onChange={(v) => setValue('trackStock', v)}
              />
              {trackStockVal && (
                <TrackLotsToggle
                  checked={trackLotsVal === true}
                  onChange={(v) => setValue('trackLots', v)}
                />
              )}
              </>
              )}

              {/* ── Estado ── */}
              <ActiveToggle
                checked={isActiveVal}
                onChange={(v) => setValue('isActive', v)}
              />
            </div>
          </div>

          {/* ── Actions ── */}
          <div className="flex gap-3 pt-6 mt-8 border-t border-slate-100 dark:border-slate-700">
            <Button type="submit" isLoading={isLoading}>
              {isEditing ? 'Guardar cambios' : 'Crear producto'}
            </Button>
            <Button type="button" variant="outline" onClick={() => navigate('/products')} disabled={isLoading}>
              Cancelar
            </Button>
          </div>
        </form>
      </Card>

      {isEditing && id && <ProductPriceHistorySection productId={id} />}
    </div>
  );
}
