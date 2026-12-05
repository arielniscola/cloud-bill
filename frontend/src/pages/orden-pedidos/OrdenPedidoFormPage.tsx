import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useForm, useFieldArray } from 'react-hook-form';
import type { FieldErrors, UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { clsx } from 'clsx';
import { Plus, Trash2, Calculator, Info, AlertTriangle, UserPlus, Search, Clock, FileText, CheckCircle2, RotateCcw, X, Tags } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Input, Select, Textarea, Modal } from '../../components/ui';
import { PageHeader, BarcodeProductInput, ProductSearchSelect, ProductCatalogModal, CustomerSearchSelect, ConfirmDialog, CreateCustomerModal, PaymentModal, ItemDetailInput, ConsumidorFinalFields, buyerDocumentError, SubmitSplitButton, LineTotalInput, PriceListLookupModal, ProductStockModal } from '../../components/shared';
import { unitPriceFromFinal, unitPriceFromLineTotal } from '../../utils/finalPrice';
import type { BarcodeProductInputHandle, SubmitSplitOption } from '../../components/shared';
import { useFormKeyboardShortcuts } from '../../hooks/useFormKeyboardShortcuts';
import { ordenPedidosService, customersService, productsService, appSettingsService, stockService, budgetsService, warehousesService, productVariantsService, cashRegistersService, bankService } from '../../services';
import type { ProductVariant } from '../../types/product-variant.types';
import type { Budget, AppSettings, Warehouse, OrdenPedido, CashRegister } from '../../types';
import type { BankAccount } from '../../types/bank.types';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { useTimeSurcharge } from '../../hooks/useTimeSurcharge';
import { applyTimeSurcharge } from '../../utils/timeSurcharge';
import { isOffline } from '../../stores/offline.store';
import { useAuthStore } from '../../stores/auth.store';
import { useFiscalModeStore } from '../../stores/fiscalMode.store';
import LotPicker from '../../components/shared/LotPicker';
import { checkStockOffline, queueSaleOffline } from '../../lib/offline/offlineSale';
import { getStockLocal } from '../../lib/offline/catalogCache';
import {
  getAppSettingsOffline,
  getWarehousesOffline,
  searchCustomersOffline,
  searchProductsOffline,
} from '../../lib/offline/adapters';
import { CURRENCY_OPTIONS, PAYMENT_TERMS_OPTIONS, DEFERRED_PAYMENT_DAYS } from '../../utils/constants';
import type { Customer, Product, Currency, CreateReciboDTO } from '../../types';
import InvoiceFastLayout from '../invoices/InvoiceFastLayout';
import InvoiceCounterLayout from '../invoices/InvoiceCounterLayout';
import { COUNTER_INLINE_METHODS, parseAmount } from '../invoices/invoiceCounter';
import type { CounterLastSale, CounterPayment } from '../invoices/invoiceCounter';

/** Qué hacer al confirmar el formulario. */
type SubmitAction = 'draft' | 'confirm';
const SUBMIT_ACTION_KEY = 'cloud-bill:orden-pedido-submit-action';

/**
 * Layout del formulario, elegido por el usuario y recordado en este navegador
 * (independiente del de la factura). Mismos tres que la factura: clásico,
 * carga rápida y mostrador.
 */
const LAYOUT_KEY = 'cloud-bill:orden-pedido-layout';
type FormLayout = 'classic' | 'fast' | 'counter';
/** Preferencia de "precios editables" de la carga rápida: es del usuario, la comparte con la factura. */
const PRICE_EDIT_KEY = 'cloud-bill:invoice-price-edit';

/**
 * Borrador local de la orden nueva, por si se cierra la pestaña sin guardar.
 * Scopeado por empresa y modo fiscal, igual que el de la factura.
 */
const localDraftKey = (companyId: string | null | undefined, fiscalMode: string) =>
  `cloud-bill:orden-pedido-draft:new:${companyId ?? 'sin-empresa'}:${fiscalMode}`;
const LOCAL_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

interface LocalDraft {
  savedAt: number;
  customerName: string;
  itemCount: number;
  values: Partial<OrdenPedidoFormData>;
  discountType: '%' | '$';
  discountValue: number;
  hasPerItemDiscount: boolean;
  warehouseId: string | null;
  exchangeRate: number;
}

function readLocalDraft(key: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as LocalDraft;
    if (!draft?.savedAt || Date.now() - draft.savedAt > LOCAL_DRAFT_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

function clearLocalDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* noop */ }
}

interface StockRow {
  warehouseId: string;
  variantId?: string | null;
  quantity: number | string;
  reservedQuantity: number | string;
}

/** Disponible = Σ (cantidad − reservado), sin que un nulo envenene la suma con NaN. */
function sumAvailable(stocks: StockRow[]): number {
  return stocks.reduce((sum, s) => {
    const qty = Number(s.quantity);
    const reserved = Number(s.reservedQuantity);
    return sum + ((Number.isFinite(qty) ? qty : 0) - (Number.isFinite(reserved) ? reserved : 0));
  }, 0);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function errorMessage(error: unknown): string | undefined {
  return (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
}

const ordenPedidoItemSchema = z.object({
  productId: z.string().optional().nullable(),
  variantId: z.string().nullable().optional(),
  description: z.string().min(1, 'Requerida'),
  // Detalle libre (solo productos no inventariados / servicios).
  detail: z.string().nullable().optional(),
  quantity: z.coerce.number().positive('> 0'),
  unitPrice: z.coerce.number().min(0, '>= 0'),
  discountPct: z.coerce.number().min(0).max(100).default(0),
  taxRate: z.coerce.number().min(0).max(100),
  // Lotes elegidos (productos con lotes); vacío = se reparten por vencimiento.
  lots: z.array(z.object({ lotId: z.string(), quantity: z.number() })).optional(),
});

const ordenPedidoSchema = z.object({
  customerId: z.string().optional().nullable(),
  // Sin cliente: nombre y DNI/CUIL del consumidor final (opcionales).
  buyerName: z.string().max(120).optional().nullable(),
  buyerDocument: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  paymentTerms: z.string().optional().nullable(),
  saleCondition: z.enum(['CONTADO', 'CUENTA_CORRIENTE']).default('CONTADO'),
  stockBehavior: z.enum(['DISCOUNT', 'RESERVE']).default('DISCOUNT'),
  currency: z.enum(['ARS', 'USD']).default('ARS'),
  items: z.array(ordenPedidoItemSchema).min(1, 'Agrega al menos un ítem'),
}).superRefine((data, ctx) => {
  // Sin cliente la orden es de Consumidor Final: no hay a quién cargarle la deuda.
  if (!data.customerId && data.saleCondition === 'CUENTA_CORRIENTE') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Una venta a cuenta corriente requiere seleccionar un cliente',
      path: ['customerId'],
    });
  }
  const docError = !data.customerId ? buyerDocumentError(data.buyerDocument) : null;
  if (docError) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: docError, path: ['buyerDocument'] });
  }
});

type OrdenPedidoFormData = z.output<typeof ordenPedidoSchema>;
type FormItem = OrdenPedidoFormData['items'][number];

const EMPTY_ITEM: FormItem = { productId: null, description: '', quantity: 1, unitPrice: 0, discountPct: 0, taxRate: 21 };

function SkeletonForm() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start animate-pulse">
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4">
        <div className="h-5 bg-slate-100 dark:bg-slate-700 rounded w-24" />
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 bg-slate-100 dark:bg-slate-700 rounded-lg" />
          ))}
        </div>
      </div>
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4">
        <div className="h-5 bg-slate-100 dark:bg-slate-700 rounded w-32" />
        <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
        <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
        <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg" />
        <div className="h-24 bg-slate-100 dark:bg-slate-700 rounded-lg mt-4" />
      </div>
    </div>
  );
}

export default function OrdenPedidoFormPage() {
  const navigate = useNavigate();
  // Lista de precios en modo consulta (no modifica nada).
  const [priceListOpen, setPriceListOpen] = useState(false);
  // Fila cuyo modal de existencias está abierto (null = cerrado).
  const [stockModalIndex, setStockModalIndex] = useState<number | null>(null);
  const { id } = useParams();
  const location = useLocation();
  const fromBudget = (location.state as { fromBudget?: Budget; fromOrdenPedido?: OrdenPedido } | null)?.fromBudget ?? null;
  const fromOrdenPedido = (location.state as { fromOrdenPedido?: OrdenPedido } | null)?.fromOrdenPedido ?? null;
  const isEditing = !!id;
  const [customers, setCustomers] = useState<Customer[]>([]);
  // El cliente elegido con búsqueda server-side no está en `customers`: se
  // cachea para poder resolverlo en la autoselección por cliente.
  const [customerCache, setCustomerCache] = useState<Record<string, Customer>>({});
  // Productos elegidos por búsqueda remota o traídos por id (pueden no estar en la precarga).
  const [productCache, setProductCache] = useState<Record<string, Product>>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [resolvedWarehouseId, setResolvedWarehouseId] = useState<string | null>(null);
  const [hasDefaultWarehouse, setHasDefaultWarehouse] = useState<boolean | null>(null); // null = loading
  const [priceSettings, setPriceSettings] = useState<Pick<AppSettings, 'stalePriceWarnDays1' | 'stalePriceWarnDays2'>>({ stalePriceWarnDays1: 10, stalePriceWarnDays2: 20 });
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(isEditing);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [stockWarnings, setStockWarnings] = useState<Array<{ productName: string; requested: number; available: number }>>([]);

  /**
   * Cotización de la orden. Antes se mandaba `exchangeRate: 1` fijo aunque la
   * moneda fuera USD, y ese 1 se propagaba: la conversión a factura lo copia
   * tal cual (OrdenPedidoController), de ahí sale el MonCotiz que se declara
   * a ARCA y el importe con el que la orden entra en los reportes en pesos.
   */
  const [exchangeRate, setExchangeRate] = useState(1);
  const [rateLoading, setRateLoading] = useState(false);

  const fetchDayRate = async () => {
    setRateLoading(true);
    try {
      const res = await fetch('https://dolarapi.com/v1/dolares/oficial');
      const data = await res.json();
      if (data?.venta) setExchangeRate(Number(data.venta));
    } catch {
      /* sin conexión: queda el valor actual, editable a mano */
    } finally {
      setRateLoading(false);
    }
  };

  const [discountType, setDiscountType] = useState<'%' | '$'>('%');
  const [discountValue, setDiscountValue] = useState(0);
  // La orden cargada puede traer un descuento distinto por línea (p. ej. venida
  // de un presupuesto). Mientras sea así se respeta tal cual: el control global
  // recién los unifica cuando el usuario lo toca.
  const [hasPerItemDiscount, setHasPerItemDiscount] = useState(false);
  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  // "Registrar pago al crear": arranca según la config de la empresa. La orden
  // recién creada queda acá mientras el modal de pago está abierto.
  const [registerPayment, setRegisterPayment] = useState(false);
  const [createdOp, setCreatedOp] = useState<OrdenPedido | null>(null);
  const [isPaymentLoading, setIsPaymentLoading] = useState(false);

  const [submitAction, setSubmitAction] = useState<SubmitAction>(() =>
    localStorage.getItem(SUBMIT_ACTION_KEY) === 'confirm' ? 'confirm' : 'draft'
  );
  const submitActionRef = useRef<SubmitAction>(submitAction);
  const [layout, setLayout] = useState<FormLayout>(() => {
    const stored = localStorage.getItem(LAYOUT_KEY);
    return stored === 'fast' || stored === 'counter' ? stored : 'classic';
  });
  const [priceEditMode, setPriceEditMode] = useState(() => localStorage.getItem(PRICE_EDIT_KEY) === '1');

  // ── Mostrador: cobro en pantalla ──
  const [counterPayment, setCounterPayment] = useState<CounterPayment>({
    method: 'CASH', cashRegisterId: '', bankAccountId: '', reference: '', received: '',
  });
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [lastSale, setLastSale] = useState<CounterLastSale | null>(null);
  const [paymentDefaultMethod, setPaymentDefaultMethod] = useState<CreateReciboDTO['paymentMethod']>('CASH');
  // Venta del mostrador cobrada con tarjeta/cheque: espera a que el modal de
  // cobro confirme para dejar la pantalla lista para la siguiente.
  const pendingCounterSaleRef = useRef<CounterLastSale | null>(null);
  const counterDataLoadedRef = useRef(false);

  const chooseLayout = (next: FormLayout) => {
    setLayout(next);
    try { localStorage.setItem(LAYOUT_KEY, next); } catch { /* noop */ }
  };
  const choosePriceEditMode = (next: boolean) => {
    setPriceEditMode(next);
    try { localStorage.setItem(PRICE_EDIT_KEY, next ? '1' : '0'); } catch { /* noop */ }
  };
  const chooseAction = (action: SubmitAction) => {
    setSubmitAction(action);
    try { localStorage.setItem(SUBMIT_ACTION_KEY, action); } catch { /* noop */ }
  };

  const fiscalMode = useFiscalModeStore((s) => s.mode);
  const companyId = useAuthStore((s) => s.user?.companyId ?? null);
  const draftKey = localDraftKey(companyId, fiscalMode);
  const isLocalDraftMode = !isEditing && !fromBudget && !fromOrdenPedido;
  // Se lee de forma sincrónica en el primer render: el auto-guardado no debe
  // pisar el borrador antes de que el usuario decida si lo restaura.
  const [pendingDraft, setPendingDraft] = useState<LocalDraft | null>(
    () => (isLocalDraftMode ? readLocalDraft(draftKey) : null)
  );
  // Restaurar un borrador no debe disparar la autoselección por cliente: pisaría
  // la condición de venta que el usuario había elegido.
  const skipCustomerAutoForRef = useRef<string | null>(null);

  const {
    register, control, handleSubmit, setValue, watch, reset, getValues,
    formState: { errors },
  } = useForm<OrdenPedidoFormData>({
    resolver: zodResolver(ordenPedidoSchema) as any,
    defaultValues: {
      currency: 'ARS',
      saleCondition: 'CONTADO',
      paymentTerms: 'Contado',
      stockBehavior: 'DISCOUNT',
      items: [{ ...EMPTY_ITEM }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  /**
   * Refleja en el control de descuento los porcentajes que trae una orden
   * cargada. Si todas las líneas comparten el mismo, se muestra como descuento
   * global; si difieren, se marca `hasPerItemDiscount` para no pisarlos.
   */
  const syncDiscountFromItems = (loaded: Array<{ discountPct?: number | string | null }>) => {
    const pcts = loaded.map((item) => Number(item.discountPct) || 0);
    const uniform = pcts.length > 0 && pcts.every((pct) => pct === pcts[0]);
    setHasPerItemDiscount(!uniform);
    setDiscountType('%');
    setDiscountValue(uniform ? pcts[0] : 0);
  };

  const cacheProducts = (loaded: Array<{ productId?: string | null; product?: Product | null }>) => {
    const found = loaded.filter((item) => item.productId && item.product);
    if (found.length === 0) return;
    setProductCache((prev) => ({
      ...prev,
      ...Object.fromEntries(found.map((item) => [item.productId as string, item.product as Product])),
    }));
  };

  const barcodeRef = useRef<BarcodeProductInputHandle>(null);

  const appendItem = () => append({ ...EMPTY_ITEM });

  const customerId = watch('customerId') || '';
  const currency = watch('currency') || 'ARS';
  const saleCondition = watch('saleCondition') || 'CONTADO';
  const items = watch('items');
  const stockBehavior = watch('stockBehavior') || 'DISCOUNT';

  // Ítems de texto libre (sin producto, p. ej. de un presupuesto): solo el
  // layout clásico tiene la columna de descripción para mostrarlos y editarlos.
  const hasFreeTextItems = items.some((it) => !it.productId && !!it.description?.trim());
  // El mostrador es para vender y seguir: no aplica a editar una orden guardada.
  const effectiveLayout: FormLayout =
    hasFreeTextItems ? 'classic' : layout === 'counter' && isEditing ? 'classic' : layout;

  const findCustomer = useCallback(
    (cid: string) => customerCache[cid] ?? customers.find((c) => c.id === cid),
    [customerCache, customers]
  );
  const findProduct = (productId: string | null | undefined) =>
    productId ? productCache[productId] ?? products.find((p) => p.id === productId) : undefined;

  // Auto-fill sale condition from customer
  useEffect(() => {
    if (isEditing) return;
    if (skipCustomerAutoForRef.current === customerId) { skipCustomerAutoForRef.current = null; return; }
    // El cliente elegido por búsqueda server-side puede no estar en `customers`.
    const customer = findCustomer(customerId);
    if (customer?.saleCondition === 'CUENTA_CORRIENTE') {
      setValue('saleCondition', 'CUENTA_CORRIENTE');
      setValue('paymentTerms', 'Cuenta Corriente');
    } else {
      setValue('saleCondition', 'CONTADO');
      setValue('paymentTerms', 'Contado');
    }
  }, [customerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recargo por horario: mientras la franja configurada esté vigente, el precio
  // de lista entra recargado en el comprobante (no toca el precio del producto).
  const timeSurcharge = useTimeSurcharge();
  const salePrice = (price: number) => applyTimeSurcharge(Number(price), timeSurcharge);
  /** Precio de lista del producto en la moneda de la orden, con el recargo horario. */
  const listPrice = (product: Product, cur: Currency = currency) =>
    salePrice(cur === 'USD' ? (product.salePriceUSD ?? 0) : product.price);

  // When currency changes, update item prices
  useEffect(() => {
    getValues('items').forEach((item, index) => {
      const product = findProduct(item.productId);
      if (!product) return;
      setValue(`items.${index}.unitPrice`, listPrice(product));
    });
  }, [currency]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Sin conexión todo esto sale de la caché local. Es lo que hace que el
        // formulario sea usable offline: sin depósitos resueltos, la validación
        // de stock termina bloqueando la venta.
        const [customersList, productsList, settingsData, warehousesData] = isOffline()
          ? await Promise.all([
              searchCustomersOffline('', 50),
              searchProductsOffline('', 1000),
              getAppSettingsOffline(),
              getWarehousesOffline(),
            ])
          : await Promise.all([
              customersService.getAll({ limit: 50, isActive: true }).then((r) => r.data),
              productsService.getAll({ limit: 1000 }).then((r) => r.data),
              appSettingsService.get().catch(() => null),
              warehousesService.getAll().catch(() => [] as Warehouse[]),
            ]);
        setCustomers(customersList);
        setProducts(productsList);
        if (settingsData) {
          setPriceSettings({
            stalePriceWarnDays1: settingsData.stalePriceWarnDays1 ?? 10,
            stalePriceWarnDays2: settingsData.stalePriceWarnDays2 ?? 20,
          });
          if (!isEditing && settingsData.defaultRegisterPaymentOrdenPedido) setRegisterPayment(true);
        }
        const activeWarehouses = warehousesData.filter((w) => w.isActive);
        setWarehouses(activeWarehouses);
        const defWh = activeWarehouses.find((w) => w.isDefault);
        if (defWh) {
          setHasDefaultWarehouse(true);
          setResolvedWarehouseId((prev) => prev ?? defWh.id);
        } else if (activeWarehouses.length === 1) {
          // Single warehouse: auto-select silently
          setHasDefaultWarehouse(true);
          setResolvedWarehouseId((prev) => prev ?? activeWarehouses[0].id);
        } else {
          setHasDefaultWarehouse(false);
        }

        // Pre-fill from budget if navigated from a presupuesto
        if (fromBudget && !isEditing) {
          reset({
            customerId: fromBudget.customerId,
            notes: fromBudget.notes,
            paymentTerms: fromBudget.paymentTerms,
            saleCondition: 'CONTADO',
            stockBehavior: 'DISCOUNT',
            currency: fromBudget.currency,
            items: fromBudget.items.map((item) => ({
              productId: item.productId,
              description: item.description,
              detail: item.detail ?? null,
              quantity: Number(item.quantity),
              unitPrice: Number(item.unitPrice),
              discountPct: Number(item.discountPct) || 0,
              taxRate: Number(item.taxRate),
            })),
          });
          syncDiscountFromItems(fromBudget.items);
          setExchangeRate(Number(fromBudget.exchangeRate) > 0 ? Number(fromBudget.exchangeRate) : 1);
        }

        // Pre-fill from existing OP if duplicating
        if (fromOrdenPedido && !isEditing) {
          reset({
            customerId: fromOrdenPedido.customerId,
            buyerName: fromOrdenPedido.buyerName ?? '',
            buyerDocument: fromOrdenPedido.buyerDocument ?? '',
            notes: fromOrdenPedido.notes,
            paymentTerms: fromOrdenPedido.paymentTerms,
            saleCondition: (fromOrdenPedido as any).saleCondition ?? 'CONTADO',
            stockBehavior: (fromOrdenPedido as any).stockBehavior ?? 'DISCOUNT',
            currency: fromOrdenPedido.currency,
            items: fromOrdenPedido.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              description: item.description,
              detail: item.detail ?? null,
              quantity: Number(item.quantity),
              unitPrice: Number(item.unitPrice),
              discountPct: Number(item.discountPct) || 0,
              taxRate: Number(item.taxRate),
            })),
          });
          syncDiscountFromItems(fromOrdenPedido.items);
          setExchangeRate(Number(fromOrdenPedido.exchangeRate) > 0 ? Number(fromOrdenPedido.exchangeRate) : 1);
        }
      } catch {
        toast.error('Error al cargar datos');
      }
    };
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isEditing) return;
    const fetchOp = async () => {
      try {
        const op = await ordenPedidosService.getById(id);
        if (op.status !== 'DRAFT') {
          toast.error('Solo se pueden editar órdenes en borrador');
          navigate(`/orden-pedidos/${id}`);
          return;
        }
        if ((op as any).warehouseId) setResolvedWarehouseId((op as any).warehouseId);
        reset({
          customerId: op.customerId,
          buyerName: op.buyerName ?? '',
          buyerDocument: op.buyerDocument ?? '',
          dueDate: op.dueDate ? op.dueDate.substring(0, 10) : null,
          notes: op.notes,
          paymentTerms: op.paymentTerms,
          saleCondition: op.saleCondition ?? 'CONTADO',
          stockBehavior: (op.stockBehavior as 'DISCOUNT' | 'RESERVE') ?? 'DISCOUNT',
          currency: op.currency,
          items: op.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId ?? null,
            description: item.description,
            detail: item.detail ?? null,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            discountPct: Number(item.discountPct) || 0,
            taxRate: Number(item.taxRate),
          })),
        });
        cacheProducts(op.items as Array<{ productId?: string | null; product?: Product | null }>);
        syncDiscountFromItems(op.items);
        setExchangeRate(Number(op.exchangeRate) > 0 ? Number(op.exchangeRate) : 1);
        if (op.customer && op.customerId) setCustomerCache((prev) => ({ ...prev, [op.customerId as string]: op.customer as Customer }));
      } catch {
        toast.error('Error al cargar orden de pedido');
        navigate('/orden-pedidos');
      } finally {
        setIsFetching(false);
      }
    };
    fetchOp();
  }, [id, isEditing, reset, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cajas y cuentas del cobro en pantalla: se piden recién al usar el mostrador.
  useEffect(() => {
    if (effectiveLayout !== 'counter' || counterDataLoadedRef.current || isOffline()) return;
    counterDataLoadedRef.current = true;
    Promise.all([
      cashRegistersService.getAll(true).catch(() => [] as CashRegister[]),
      bankService.getAll().catch(() => [] as BankAccount[]),
      appSettingsService.get().catch(() => null),
    ]).then(([crs, banks, settings]) => {
      const activeBanks = banks.filter((b) => b.isActive);
      setCashRegisters(crs);
      setBankAccounts(activeBanks);
      const preferred = settings?.defaultInvoiceCashRegisterId
        ? crs.find((c) => c.id === settings.defaultInvoiceCashRegisterId)
        : null;
      setCounterPayment((prev) => ({
        ...prev,
        cashRegisterId: prev.cashRegisterId || preferred?.id || crs[0]?.id || '',
        bankAccountId: prev.bankAccountId || activeBanks[0]?.id || '',
      }));
    });
  }, [effectiveLayout]);

  // ── Borrador local ──────────────────────────────────────────────────────
  // Red de seguridad ante el cierre accidental de la pestaña. No reemplaza al
  // borrador del servidor: ese recién existe cuando se guarda la orden.
  const draftSnapshot = JSON.stringify({
    values: watch(), discountType, discountValue, hasPerItemDiscount,
    warehouseId: resolvedWarehouseId, exchangeRate,
  });

  useEffect(() => {
    if (!isLocalDraftMode) return;
    const snapshot = JSON.parse(draftSnapshot) as Omit<LocalDraft, 'savedAt' | 'customerName' | 'itemCount'>;
    const draftItems = snapshot.values.items ?? [];
    // Elegir cliente o cargar un ítem solo puede venir del usuario: sirve para
    // distinguir una carga real del formulario recién montado.
    const worthSaving = !!snapshot.values.customerId
      || draftItems.some((item) => item.productId || item.description?.trim());

    // El banner no congela el auto-guardado: si el usuario lo ignora y arranca
    // una orden nueva, esa carga pasa a ser el borrador vigente.
    if (pendingDraft) {
      if (!worthSaving) return;
      setPendingDraft(null);
      return;
    }

    if (!worthSaving) { clearLocalDraft(draftKey); return; }
    const timer = setTimeout(() => {
      const draft: LocalDraft = {
        ...snapshot,
        savedAt: Date.now(),
        customerName: findCustomer(snapshot.values.customerId ?? '')?.name ?? '',
        itemCount: draftItems.filter((item) => item.productId || item.description?.trim()).length,
      };
      try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* quota */ }
    }, 600);
    return () => clearTimeout(timer);
  }, [isLocalDraftMode, pendingDraft, draftSnapshot, findCustomer, draftKey]);

  const restoreDraft = () => {
    if (!pendingDraft) return;
    skipCustomerAutoForRef.current = pendingDraft.values.customerId ?? '';
    reset(pendingDraft.values as OrdenPedidoFormData);
    setDiscountType(pendingDraft.discountType);
    setDiscountValue(pendingDraft.discountValue);
    setHasPerItemDiscount(pendingDraft.hasPerItemDiscount);
    if (pendingDraft.warehouseId) setResolvedWarehouseId(pendingDraft.warehouseId);
    if (pendingDraft.exchangeRate > 0) setExchangeRate(pendingDraft.exchangeRate);
    setPendingDraft(null);
    toast.success('Borrador restaurado');
  };

  const discardDraft = () => {
    clearLocalDraft(draftKey);
    setPendingDraft(null);
  };

  // ── Stock por fila ──────────────────────────────────────────────────────
  // Se cachea el stock completo del producto (todos los depósitos y variantes)
  // y se filtra al mostrar, así cambiar de depósito no vuelve a pedir nada.
  // Sin conexión sale de la caché local (foto del último sync).
  const [stockByProduct, setStockByProduct] = useState<Record<string, StockRow[] | 'loading' | 'error'>>({});

  const loadStockFor = async (productId: string) => {
    if (productId in stockByProduct) return;
    setStockByProduct((prev) => ({ ...prev, [productId]: 'loading' }));
    try {
      const stocks: StockRow[] = isOffline()
        ? await getStockLocal(productId)
        : await stockService.getProductStock(productId);
      setStockByProduct((prev) => ({ ...prev, [productId]: stocks }));
    } catch {
      // No se marca 0: no saber cuánto hay no es lo mismo que no haber.
      setStockByProduct((prev) => ({ ...prev, [productId]: 'error' }));
    }
  };

  const effectiveWarehouseId = resolvedWarehouseId ?? '';

  /** Disponible (cantidad − reservado) en el depósito y la variante de la fila. */
  const stockFor = (productId: string, variantId: string | null):
    { state: 'loading' | 'error' } | { state: 'ok'; available: number } => {
    const entry = stockByProduct[productId];
    if (entry === undefined || entry === 'loading') return { state: 'loading' };
    if (entry === 'error') return { state: 'error' };
    return {
      state: 'ok',
      available: sumAvailable(entry
        .filter((s) => (!effectiveWarehouseId || s.warehouseId === effectiveWarehouseId)
          && (s.variantId ?? null) === variantId)),
    };
  };

  const [variantsByProduct, setVariantsByProduct] = useState<Record<string, ProductVariant[]>>({});

  const loadVariantsFor = async (productId: string) => {
    if (variantsByProduct[productId] || isOffline()) return;
    try {
      const list = await productVariantsService.getByProduct(productId);
      setVariantsByProduct((prev) => ({ ...prev, [productId]: list }));
    } catch {
      setVariantsByProduct((prev) => ({ ...prev, [productId]: [] }));
    }
  };

  const handleProductChange = (index: number, productId: string, picked?: Product) => {
    const product = picked ?? products.find((p) => p.id === productId);
    setValue(`items.${index}.lots`, undefined);
    if (product) {
      setProductCache((prev) => ({ ...prev, [product.id]: product }));
      setValue(`items.${index}.productId`, productId);
      setValue(`items.${index}.variantId`, null);
      setValue(`items.${index}.description`, product.name);
      setValue(`items.${index}.detail`, null);
      setValue(`items.${index}.unitPrice`, listPrice(product));
      setValue(`items.${index}.taxRate`, product.taxRate);
      void loadVariantsFor(productId);
      if (product.trackStock !== false) void loadStockFor(productId);
    } else {
      setValue(`items.${index}.productId`, null);
      setValue(`items.${index}.variantId`, null);
    }
  };

  const handleVariantChange = (index: number, variantId: string) => {
    const item = items[index];
    if (!item?.productId) return;
    const variant = (variantsByProduct[item.productId] ?? []).find((v) => v.id === variantId);
    setValue(`items.${index}.variantId`, variantId || null);
    setValue(`items.${index}.lots`, undefined); // los lotes son por variante
    if (variant && variant.priceOverride !== null && variant.priceOverride !== undefined) {
      setValue(`items.${index}.unitPrice`, salePrice(Number(variant.priceOverride)));
    }
    const baseDesc = findProduct(item.productId)?.name ?? '';
    setValue(`items.${index}.description`, variant ? `${baseDesc} · ${variant.name}` : baseDesc);
  };

  // Pre-cargar variantes y stock cuando hay items con productId (edición,
  // presupuesto, duplicado o borrador restaurado). Se depende del set de
  // productos, no de la cantidad de filas.
  const itemProductIds = Array.from(
    new Set(items.map((it) => it.productId).filter(Boolean) as string[])
  );
  const itemProductIdsKey = itemProductIds.join(',');

  useEffect(() => {
    itemProductIds.forEach((pid) => {
      if (!variantsByProduct[pid]) void loadVariantsFor(pid);
      if (!(pid in stockByProduct)) void loadStockFor(pid);
    });
  }, [itemProductIdsKey]);

  // El catálogo supera la precarga de 1000: un ítem restaurado o traído puede
  // referir a un producto que no está en memoria. La carga rápida y el
  // mostrador muestran el nombre como texto, así que hay que traerlo por id.
  useEffect(() => {
    if (isOffline()) return;
    itemProductIds
      .filter((pid) => !productCache[pid] && !products.some((p) => p.id === pid))
      .forEach((pid) => {
        productsService.getById(pid)
          .then((product) => setProductCache((prev) => (prev[pid] ? prev : { ...prev, [pid]: product })))
          .catch(() => { /* el nombre queda genérico; no bloquea la carga */ });
      });
  }, [itemProductIdsKey, products]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBarcodeAdd = (product: Product, qty: number = 1) => {
    setProductCache((prev) => ({ ...prev, [product.id]: product }));
    if (product.trackStock !== false) void loadStockFor(product.id);
    void loadVariantsFor(product.id);
    const existingIndex = items.findIndex((item) => item.productId === product.id);
    if (existingIndex >= 0) {
      setValue(`items.${existingIndex}.quantity`, Number(items[existingIndex].quantity) + qty);
      return;
    }
    // Reutilizar la fila vacía inicial: si queda, su descripción requerida bloquea el submit
    const emptyIndex = items.findIndex(
      (item) => !item.productId && !item.description?.trim() && !Number(item.unitPrice)
    );
    if (emptyIndex >= 0) {
      setValue(`items.${emptyIndex}.productId`, product.id);
      setValue(`items.${emptyIndex}.variantId`, null);
      setValue(`items.${emptyIndex}.description`, product.name);
      setValue(`items.${emptyIndex}.quantity`, qty);
      setValue(`items.${emptyIndex}.unitPrice`, listPrice(product));
      setValue(`items.${emptyIndex}.discountPct`, 0);
      setValue(`items.${emptyIndex}.taxRate`, product.taxRate);
    } else {
      append({ productId: product.id, description: product.name, quantity: qty, unitPrice: listPrice(product), discountPct: 0, taxRate: product.taxRate });
    }
  };

  const handleQuantityChange = (index: number, quantity: number) => {
    setValue(`items.${index}.quantity`, quantity);
  };

  // Precio final con IVA: se guarda el neto que, sumado el IVA, da exactamente
  // ese precio. Lo usa el Mostrador.
  const handleCounterPriceChange = (index: number, finalPrice: number) => {
    const taxRate = Number(items[index]?.taxRate) || 0;
    setValue(`items.${index}.unitPrice`, unitPriceFromFinal(finalPrice, taxRate), { shouldDirty: true, shouldValidate: true });
  };

  const itemBase = (item: FormItem | undefined) =>
    (Number(item?.quantity) || 0) * (Number(item?.unitPrice) || 0);

  const subtotalBase = items.reduce((acc, item) => acc + itemBase(item), 0);

  // El backend guarda el descuento como un porcentaje por ítem, así que el
  // descuento global en $ se expresa como el % equivalente sobre el subtotal.
  // Líneas y resumen se calculan con este mismo porcentaje: es lo que evita
  // que la columna "Total" no cierre con el total de la orden.
  const globalDiscountPct = discountType === '%'
    ? Math.min(discountValue, 100)
    : (subtotalBase > 0 ? (Math.min(discountValue, subtotalBase) / subtotalBase) * 100 : 0);

  const itemDiscountPct = (index: number) =>
    hasPerItemDiscount ? Number(items[index]?.discountPct) || 0 : globalDiscountPct;

  const calcItemAmounts = (index: number) => {
    const item = items[index];
    const base = itemBase(item);
    const discount = (base * itemDiscountPct(index)) / 100;
    const net = base - discount;
    const tax = net * ((Number(item?.taxRate) || 0) / 100);
    return { base, discount, net, tax, total: net + tax };
  };

  // Total de la línea tipeado: se recalcula el unitario neto para que
  // cantidad × unitario − descuento + IVA dé exactamente ese total.
  const handleLineTotalChange = (index: number, lineTotal: number) => {
    const item = items[index];
    const globalAmount = !hasPerItemDiscount && discountType === '$' ? discountValue : 0;
    const unitPrice = unitPriceFromLineTotal({
      lineTotal,
      quantity: Number(item?.quantity) || 0,
      taxRate: Number(item?.taxRate) || 0,
      discountPct: globalAmount > 0 ? 0 : itemDiscountPct(index),
      globalDiscountAmount: globalAmount,
      otherLinesBase: subtotalBase - itemBase(item),
    });
    if (unitPrice !== null) setValue(`items.${index}.unitPrice`, unitPrice, { shouldDirty: true, shouldValidate: true });
  };

  const totals = items.reduce(
    (acc, _item, index) => {
      const { base, discount, tax } = calcItemAmounts(index);
      return {
        subtotal: acc.subtotal + base,
        discountAmount: acc.discountAmount + discount,
        taxAmount: acc.taxAmount + tax,
      };
    },
    { subtotal: 0, discountAmount: 0, taxAmount: 0 }
  );
  const grandTotal = totals.subtotal - totals.discountAmount + totals.taxAmount;

  const setGlobalDiscount = (nextType: '%' | '$', nextValue: number) => {
    setHasPerItemDiscount(false);
    setDiscountType(nextType);
    setDiscountValue(nextValue);
  };

  /**
   * Descuento tocado desde una línea (carga rápida). Pasa la orden a descuentos
   * por ítem: el control global recién los vuelve a unificar si el usuario lo usa.
   */
  const handleItemDiscountChange = (index: number, pct: number) => {
    if (!hasPerItemDiscount) {
      items.forEach((_item, i) => {
        if (i !== index) setValue(`items.${i}.discountPct`, itemDiscountPct(i));
      });
      setHasPerItemDiscount(true);
      setDiscountValue(0);
    }
    setValue(`items.${index}.discountPct`, Math.min(Math.max(pct, 0), 100));
  };

  const paymentTermsValue =
    saleCondition === 'CUENTA_CORRIENTE' && watch('paymentTerms') === 'Cuenta Corriente'
      ? 'CUENTA_CORRIENTE'
      : (watch('paymentTerms') ?? '');

  const handlePaymentTermsChange = (v: string) => {
    if (v === 'CUENTA_CORRIENTE') {
      setValue('saleCondition', 'CUENTA_CORRIENTE');
      setValue('paymentTerms', 'Cuenta Corriente');
    } else if (DEFERRED_PAYMENT_DAYS[v]) {
      setValue('saleCondition', 'CUENTA_CORRIENTE');
      setValue('paymentTerms', v);
      const due = new Date();
      due.setDate(due.getDate() + DEFERRED_PAYMENT_DAYS[v]);
      setValue('dueDate', due.toISOString().substring(0, 10));
    } else {
      setValue('saleCondition', 'CONTADO');
      setValue('paymentTerms', v || null);
    }
  };

  // Returns 0 = ok, 1 = amber warning, 2 = red warning
  const getPriceStaleness = (productId: string | null | undefined): 0 | 1 | 2 => {
    const product = findProduct(productId);
    if (!product?.priceUpdatedAt) return 0;
    const days = Math.floor((Date.now() - new Date(product.priceUpdatedAt).getTime()) / 86_400_000);
    if (days >= priceSettings.stalePriceWarnDays2) return 2;
    if (days >= priceSettings.stalePriceWarnDays1) return 1;
    return 0;
  };

  // El lote se elige solo si la orden descuenta stock (offline se reparten al subir).
  const canPickLots = stockBehavior === 'DISCOUNT' && !!resolvedWarehouseId && !isOffline();
  const renderLotPicker = (index: number) => {
    const item = items[index];
    if (!canPickLots || !item?.productId || !findProduct(item.productId)?.trackLots) return null;
    return (
      <LotPicker
        productId={item.productId}
        variantId={item.variantId ?? null}
        warehouseId={resolvedWarehouseId as string}
        quantity={Number(item.quantity) || 0}
        value={item.lots}
        onChange={(lots) => setValue(`items.${index}.lots`, lots)}
      />
    );
  };

  // Detalle libre de la línea: solo para productos no inventariados (servicios).
  // Si ya tiene uno (edición) se muestra aunque el producto no esté en memoria.
  const renderItemDetail = (index: number) => {
    const item = items[index];
    if (!item?.productId || (findProduct(item.productId)?.trackStock !== false && !item.detail)) return null;
    return (
      <ItemDetailInput
        value={item.detail}
        onChange={(value) => setValue(`items.${index}.detail`, value)}
      />
    );
  };

  const renderStockBadge = (index: number) => {
    const item = items[index];
    if (!item?.productId || findProduct(item.productId)?.trackStock === false) return null;
    const stock = stockFor(item.productId, item.variantId ?? null);
    if (stock.state !== 'ok') {
      return (
        <span className="block mt-1 text-[11px] text-slate-300 dark:text-slate-600">
          {stock.state === 'loading' ? 'Consultando stock…' : 'Stock no disponible'}
        </span>
      );
    }
    const available = stock.available;
    const short = (Number(item.quantity) || 0) > available;
    return (
      <button
        type="button"
        onClick={() => setStockModalIndex(index)}
        title={`Disponible en ${warehouses.find((w) => w.id === effectiveWarehouseId)?.name ?? 'todos los depósitos'} (cantidad menos reservado). Clic para ver existencias.`}
        className={`inline-flex items-center gap-1 mt-1 cursor-pointer hover:ring-2 hover:ring-primary-300 text-[11px] font-semibold px-1.5 py-0.5 rounded-full border leading-none ${
          short
            ? 'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-900/30 dark:border-red-800'
            : available <= 0
              ? 'text-slate-500 bg-slate-50 border-slate-200 dark:text-slate-400 dark:bg-slate-700 dark:border-slate-600'
              : 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-900/30 dark:border-emerald-800'
        }`}
      >
        {short && <AlertTriangle className="w-2.5 h-2.5" />}
        {available <= 0 ? 'Sin stock' : `Disp. ${formatNumber(available, Number.isInteger(available) ? 0 : 2)}`}
      </button>
    );
  };

  const buildItemDTO = (item: FormItem, discountPct: number) => {
    const base = item.quantity * item.unitPrice;
    const discountAmt = base * (discountPct / 100);
    const subtotal = base - discountAmt;
    const taxAmount = subtotal * (item.taxRate / 100);
    return {
      productId: item.productId || null,
      // Antes no se mandaba: la orden perdía la variante y el stock salía del producto base.
      variantId: item.productId ? item.variantId || null : null,
      description: item.description,
      detail: item.detail?.trim() || null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPct,
      taxRate: item.taxRate,
      subtotal,
      taxAmount,
      total: subtotal + taxAmount,
      ...(item.lots?.length ? { lots: item.lots } : {}),
    };
  };

  /**
   * Validación de stock contra el backend: mira el depósito de la orden y la
   * variante de cada línea (antes sumaba todos los depósitos y variantes), y
   * saltea los productos no inventariados, igual que el servidor.
   */
  const checkStockOnline = async (formItems: OrdenPedidoFormData['items']) => {
    const requested = new Map<string, { productId: string; variantId: string | null; qty: number }>();
    for (const item of formItems) {
      if (!item.productId || findProduct(item.productId)?.trackStock === false) continue;
      const variantId = item.variantId ?? null;
      const key = `${item.productId}|${variantId ?? ''}`;
      const entry = requested.get(key);
      if (entry) entry.qty += Number(item.quantity) || 0;
      else requested.set(key, { productId: item.productId, variantId, qty: Number(item.quantity) || 0 });
    }
    if (requested.size === 0) return [];

    const productIds = Array.from(new Set(Array.from(requested.values(), (r) => r.productId)));
    const fetched = new Map<string, StockRow[] | null>();
    await Promise.all(productIds.map(async (productId) => {
      try {
        fetched.set(productId, await stockService.getProductStock(productId));
      } catch {
        fetched.set(productId, null); // sin dato: no bloquear la venta
      }
    }));

    const warnings: Array<{ productName: string; requested: number; available: number }> = [];
    for (const { productId, variantId, qty } of requested.values()) {
      const stocks = fetched.get(productId);
      if (!stocks) continue;
      const available = sumAvailable(stocks.filter((s) =>
        (!resolvedWarehouseId || s.warehouseId === resolvedWarehouseId) && (s.variantId ?? null) === variantId));
      if (qty > available) {
        const variant = variantId ? (variantsByProduct[productId] ?? []).find((v) => v.id === variantId) : null;
        warnings.push({
          productName: `${findProduct(productId)?.name ?? productId}${variant ? ` · ${variant.name}` : ''}`,
          requested: qty,
          available,
        });
      }
    }
    return warnings;
  };

  /** Deja el mostrador listo para la venta siguiente, con el aviso de la que terminó. */
  const startNewSale = (sale: CounterLastSale) => {
    pendingCounterSaleRef.current = null;
    setCreatedOp(null);
    reset({
      customerId: '',
      buyerName: '',
      buyerDocument: '',
      saleCondition: 'CONTADO',
      paymentTerms: 'Contado',
      stockBehavior: 'DISCOUNT',
      currency: getValues('currency') || 'ARS',
      dueDate: undefined,
      notes: undefined,
      items: [{ ...EMPTY_ITEM }],
    });
    setDiscountType('%');
    setDiscountValue(0);
    setHasPerItemDiscount(false);
    // El stock cacheado ya no refleja lo que se acaba de vender.
    setStockByProduct({});
    setCounterPayment((prev) => ({ ...prev, method: 'CASH', reference: '', received: '' }));
    setLastSale(sale);
  };

  const onSubmit = async (data: OrdenPedidoFormData) => {
    const action = submitActionRef.current;
    const isCounter = effectiveLayout === 'counter' && !isEditing;
    // Sin conexion no se puede editar una venta ya guardada en el servidor:
    // no la tenemos y no hay forma de resolver el conflicto despues.
    if (isOffline() && isEditing) {
      toast.error('Sin conexion no se pueden editar ordenes ya guardadas');
      return;
    }

    if (data.stockBehavior === 'DISCOUNT') {
      // Offline el stock sale de la cache local (foto del último sync);
      // online se consulta al backend.
      const warnings = isOffline()
        ? await checkStockOffline(data.items, resolvedWarehouseId)
        : await checkStockOnline(data.items);
      if (warnings.length > 0) {
        setStockWarnings(warnings);
        return;
      }
    }

    // Validate warehouse when DISCOUNT mode and items with product
    const hasItemsWithProduct = data.items.some((i) => i.productId);
    if (data.stockBehavior === 'DISCOUNT' && hasItemsWithProduct && !resolvedWarehouseId) {
      toast.error('Seleccioná un almacén para descontar el stock');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        customerId: data.customerId || null,
        buyerName: data.customerId ? null : (data.buyerName?.trim() || null),
        buyerDocument: data.customerId ? null : (data.buyerDocument?.replace(/\D/g, '') || null),
        dueDate: data.dueDate || null,
        notes: data.notes || null,
        paymentTerms: data.paymentTerms || null,
        saleCondition: data.saleCondition,
        stockBehavior: data.stockBehavior,
        currency: data.currency,
        // En pesos la cotización no aplica; en USD va la que cargó el usuario.
        exchangeRate: data.currency === 'ARS' ? 1 : (exchangeRate || 1),
        warehouseId: resolvedWarehouseId,
        items: data.items.map((item) =>
          buildItemDTO(item, hasPerItemDiscount ? Number(item.discountPct) || 0 : globalDiscountPct)
        ),
      };
      const customerName = data.customerId
        ? findCustomer(data.customerId)?.name ?? null
        : (data.buyerName?.trim() || null);

      // ── Sin conexión: la venta se guarda en la cola local ──────────
      // Toma número provisional y descuenta el stock cacheado. El número
      // definitivo lo asigna el servidor cuando la venta se sube.
      if (isOffline()) {
        const queued = await queueSaleOffline({
          payload: { ...payload, budgetId: fromBudget?.id ?? null },
          items: data.items,
          warehouseId: resolvedWarehouseId,
          stockBehavior: data.stockBehavior,
          total: grandTotal,
          customerName,
        });
        if (isLocalDraftMode) clearLocalDraft(draftKey);
        if (isCounter) {
          toast.success(`Venta guardada sin conexión — ${queued.provisionalNumber}. El cobro se registra cuando se suba.`, { duration: 6000 });
          startNewSale({ id: '', label: `Venta ${queued.provisionalNumber} · sin conexión`, total: round2(grandTotal), change: 0, paid: false });
          return;
        }
        toast.success(`Venta guardada sin conexión — ${queued.provisionalNumber}`);
        navigate('/ventas-pendientes');
        return;
      }

      let op: OrdenPedido;
      try {
        if (isEditing) {
          op = await ordenPedidosService.update(id, payload);
        } else {
          // budgetId solo al crear: deja navegable la cadena presupuesto → OP
          op = await ordenPedidosService.create({ ...payload, budgetId: fromBudget?.id ?? null });
          // If created from a budget, mark it as CONVERTED
          if (fromBudget) {
            await budgetsService.updateStatus(fromBudget.id, { status: 'CONVERTED' }).catch(() => null);
          }
        }
        if (isLocalDraftMode) clearLocalDraft(draftKey);
      } catch (error: unknown) {
        toast.error(errorMessage(error) || 'Error al guardar orden de pedido');
        return;
      }
      const opId = op.id ?? id;

      // Confirmar va después de guardar. Si falla, la orden ya quedó guardada
      // como borrador: se avisa y se navega al detalle para reintentar.
      const mustConfirm = action === 'confirm' || isCounter;
      if (mustConfirm && (op.status ?? 'DRAFT') === 'DRAFT') {
        try {
          op = await ordenPedidosService.updateStatus(opId, { status: 'CONFIRMED' });
        } catch (error: unknown) {
          toast.error(`${errorMessage(error) || 'Error al confirmar'} — la orden quedó guardada como borrador`, { duration: 8000 });
          navigate(`/orden-pedidos/${opId}`);
          return;
        }
      }

      if (isCounter) {
        const total = round2(grandTotal);
        const sale: CounterLastSale = {
          id: opId,
          label: `Orden de pedido ${op.number ?? ''}`.trim(),
          total,
          change: 0,
          paid: false,
        };
        if (data.saleCondition === 'CUENTA_CORRIENTE') {
          toast.success('Orden confirmada a cuenta corriente');
          startNewSale(sale);
          return;
        }
        const method = counterPayment.method;
        if (COUNTER_INLINE_METHODS.includes(method)) {
          try {
            await ordenPedidosService.pay(opId, {
              amount: total,
              paymentMethod: method,
              cashRegisterId: method === 'CASH' ? counterPayment.cashRegisterId || null : null,
              bankAccountId: method === 'BANK_TRANSFER' ? counterPayment.bankAccountId || null : null,
              reference: counterPayment.reference.trim() || null,
              ...(data.currency === 'USD' ? { exchangeRate: exchangeRate || 1 } : {}),
            });
          } catch (error: unknown) {
            toast.error(
              `${errorMessage(error) || 'Error al registrar el cobro'} — la orden quedó confirmada: registrá el cobro desde el detalle`,
              { duration: 8000 }
            );
            navigate(`/orden-pedidos/${opId}`);
            return;
          }
          const received = parseAmount(counterPayment.received);
          toast.success('Venta cobrada');
          startNewSale({ ...sale, paid: true, change: method === 'CASH' && received > total ? round2(received - total) : 0 });
          return;
        }
        // Tarjeta o cheque: el modal completa el detalle y, al confirmar,
        // arranca la venta siguiente.
        pendingCounterSaleRef.current = { ...sale, paid: true };
        setPaymentDefaultMethod(method);
        setCreatedOp(op);
        return;
      }

      if (isEditing) toast.success(mustConfirm ? 'Orden actualizada y confirmada' : 'Orden de pedido actualizada');
      else toast.success(mustConfirm ? 'Orden de pedido creada y confirmada' : 'Orden de pedido creada');
      if (!isEditing && registerPayment && data.saleCondition !== 'CUENTA_CORRIENTE') {
        setPaymentDefaultMethod('CASH');
        setCreatedOp(op);
      } else {
        navigate(`/orden-pedidos/${opId}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * React Hook Form enfoca el primer input con error, pero solo los que pasan
   * por register(): cliente y producto son selects a medida y quedaban afuera,
   * así que el submit no hacía nada visible si el error estaba fuera de pantalla.
   */
  const onInvalid = (formErrors: FieldErrors<OrdenPedidoFormData>) => {
    const itemErrors = Array.isArray(formErrors.items) ? formErrors.items : [];
    const itemIndex = itemErrors.findIndex((itemError) => itemError);
    const targetId = itemIndex >= 0
      ? `invoice-item-${itemIndex}`
      : formErrors.customerId || formErrors.buyerDocument ? 'invoice-meta' : null;
    if (targetId) document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstItemError = itemErrors.find((itemError) => itemError);
    const firstMessage =
      formErrors.customerId?.message ??
      formErrors.buyerDocument?.message ??
      formErrors.items?.message ??
      (firstItemError?.description ? 'Elegí un producto o escribí la descripción del ítem' : undefined) ??
      firstItemError?.quantity?.message ??
      'Revisá los campos marcados en rojo';
    toast.error(firstMessage);
  };

  const runSubmit = (action: SubmitAction) => {
    submitActionRef.current = action;
    void handleSubmit(onSubmit, onInvalid)();
  };

  const submitCounter = () => {
    if (isLoading || createdOp) return;
    if (saleCondition !== 'CUENTA_CORRIENTE' && !isOffline()) {
      const { method, received } = counterPayment;
      if (method === 'CASH' && !counterPayment.cashRegisterId) {
        toast.error('No hay una caja abierta para registrar el efectivo');
        return;
      }
      if (method === 'BANK_TRANSFER' && !counterPayment.bankAccountId) {
        toast.error('Elegí la cuenta bancaria de la transferencia');
        return;
      }
      const receivedAmount = parseAmount(received);
      if (method === 'CASH' && receivedAmount > 0 && receivedAmount < round2(grandTotal)) {
        toast.error('El efectivo recibido no alcanza para el total');
        return;
      }
    }
    runSubmit('confirm');
  };

  useFormKeyboardShortcuts({
    onSubmit: () => (effectiveLayout === 'counter' && !isEditing ? submitCounter() : runSubmit(submitAction)),
    onAddItem: appendItem,
    onCancel: () => setShowExitConfirm(true),
    onDuplicateLastItem: () => {
      if (items.length === 0) return;
      append({ ...items[items.length - 1] });
    },
    onDeleteLastItem: () => {
      if (fields.length > 1) remove(fields.length - 1);
    },
    onFocusBarcode: () => barcodeRef.current?.focus(),
  });

  // Solo se cobra una orden confirmada: si nació en borrador se confirma recién
  // al registrar el pago, así cancelar el modal la deja como estaba.
  const handlePaymentConfirm = async (data: CreateReciboDTO) => {
    if (!createdOp) return;
    setIsPaymentLoading(true);
    try {
      if (createdOp.status === 'DRAFT') {
        const confirmed = await ordenPedidosService.updateStatus(createdOp.id, { status: 'CONFIRMED' });
        setCreatedOp(confirmed);
      }
      await ordenPedidosService.pay(createdOp.id, data);
      toast.success('Pago registrado');
      const counterSale = pendingCounterSaleRef.current;
      if (counterSale) {
        startNewSale(counterSale);
        return;
      }
      navigate(`/orden-pedidos/${createdOp.id}`);
    } catch (error: unknown) {
      toast.error(errorMessage(error) || 'Error al registrar pago');
    } finally {
      setIsPaymentLoading(false);
    }
  };

  const pageTitle = isEditing ? 'Editar Orden de Pedido'
    : fromBudget ? `Nueva Orden de Pedido (desde ${fromBudget.number})`
    : fromOrdenPedido ? `Nueva Orden de Pedido (desde ${fromOrdenPedido.number})`
    : 'Nueva Orden de Pedido';
  const backTo = isEditing ? `/orden-pedidos/${id}` : '/orden-pedidos';

  if (isFetching) return (
    <div>
      <PageHeader title={pageTitle} backTo={backTo} />
      <SkeletonForm />
    </div>
  );

  const submitOptions: Array<SubmitSplitOption<SubmitAction>> = [
    {
      value: 'draft',
      label: isEditing ? 'Guardar cambios' : 'Crear orden',
      hint: 'Queda en borrador: editable y sin cobrar.',
      icon: FileText,
    },
    {
      value: 'confirm',
      label: isEditing ? 'Guardar y confirmar' : 'Crear y confirmar',
      hint: 'Genera el remito y la deja lista para cobrar o facturar.',
      icon: CheckCircle2,
    },
  ];

  const renderFormActions = (direction: 'stacked' | 'inline') => (
    <div className={direction === 'stacked' ? 'flex flex-col gap-2.5' : 'flex flex-row-reverse items-center gap-2.5'}>
      <SubmitSplitButton
        action={submitAction}
        options={submitOptions}
        isLoading={isLoading}
        onSelect={chooseAction}
        onSubmit={runSubmit}
      />
      <Button
        type="button"
        variant="outline"
        className={direction === 'stacked' ? 'w-full justify-center' : 'justify-center'}
        onClick={() => setShowExitConfirm(true)}
      >
        Cancelar
      </Button>
    </div>
  );

  const paymentToggle = !isEditing && saleCondition !== 'CUENTA_CORRIENTE' ? (
    <label className="flex items-center gap-3 cursor-pointer">
      <input
        type="checkbox"
        className="w-4 h-4 rounded text-primary-600 border-slate-300 dark:border-slate-600 focus:ring-primary-500 dark:bg-slate-700"
        checked={registerPayment}
        onChange={(e) => setRegisterPayment(e.target.checked)}
      />
      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Registrar pago al crear</span>
    </label>
  ) : null;

  const layoutSwitch = (
    <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-600 p-0.5 bg-white dark:bg-slate-800">
      {([
        ['classic', 'Clásico'],
        ['fast', 'Carga rápida'],
        ...(isEditing ? [] : [['counter', 'Mostrador']]),
      ] as Array<[FormLayout, string]>).map(([value, label]) => {
        const blocked = hasFreeTextItems && value !== 'classic';
        return (
          <button
            key={value}
            type="button"
            disabled={blocked}
            title={blocked ? 'La orden tiene ítems sin producto: solo se editan en el layout clásico' : undefined}
            onClick={() => chooseLayout(value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              effectiveLayout === value
                ? 'bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const buyerFields = (compact = false) => !customerId ? (
    <ConsumidorFinalFields
      compact={compact}
      name={watch('buyerName') ?? ''}
      document={watch('buyerDocument') ?? ''}
      onNameChange={(v) => setValue('buyerName', v)}
      onDocumentChange={(v) => setValue('buyerDocument', v, { shouldValidate: !!errors.buyerDocument })}
      error={errors.buyerDocument?.message}
    />
  ) : null;

  const onCustomerChange = (pickedId: string, picked?: Customer) => {
    if (picked) setCustomerCache((prev) => ({ ...prev, [pickedId]: picked }));
    setValue('customerId', pickedId || null);
  };

  const currencyFields = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <Select
        label="Moneda"
        options={CURRENCY_OPTIONS}
        value={currency}
        onChange={(value) => setValue('currency', value as Currency)}
      />
      {currency === 'USD' && (
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Cotización (USD → ARS)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              step="0.01"
              value={exchangeRate || ''}
              placeholder="0.00"
              onChange={(e) => setExchangeRate(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm text-right rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-400"
            />
            <button
              type="button"
              onClick={fetchDayRate}
              disabled={rateLoading}
              className="shrink-0 text-xs px-2.5 py-2 rounded-lg border border-primary-200 dark:border-primary-800 text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/30 disabled:opacity-50"
            >
              {rateLoading ? '…' : 'Hoy'}
            </button>
          </div>
          {grandTotal > 0 && exchangeRate > 0 ? (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              ≈ {formatCurrency(grandTotal * exchangeRate, 'ARS')} (Banco Nación venta, editable)
            </p>
          ) : (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
              Sin cotización la orden queda a 1, y ese valor se copia a la factura y al CAE.
            </p>
          )}
        </div>
      )}
    </div>
  );

  // Las filas de la carga rápida/mostrador validan el producto; en la OP el
  // campo requerido es la descripción, que se completa al elegir el producto.
  const layoutItemErrors = (Array.isArray(errors.items) ? errors.items : []).map((e) => e ? ({
    productId: e.description ? { message: 'Elegí un producto' } : undefined,
    quantity: e.quantity,
    unitPrice: e.unitPrice,
  }) : undefined);
  const layoutItems = items.map((it) => ({ ...it, productId: it.productId ?? '' }));
  const selectedCustomer = findCustomer(customerId);

  return (
    <div>
      <PageHeader
        title={pageTitle}
        backTo={backTo}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => setPriceListOpen(true)} title="Consultar la lista de precios (solo lectura)">
            <Tags className="w-4 h-4 mr-1.5" />
            Lista de precios
          </Button>
        }
      />
      <PriceListLookupModal isOpen={priceListOpen} onClose={() => setPriceListOpen(false)} />
      <ProductStockModal
        isOpen={stockModalIndex !== null && !!items[stockModalIndex]?.productId}
        onClose={() => setStockModalIndex(null)}
        productId={stockModalIndex !== null ? items[stockModalIndex]?.productId ?? null : null}
        variantId={stockModalIndex !== null ? items[stockModalIndex]?.variantId ?? null : null}
        variantName={stockModalIndex !== null && items[stockModalIndex]?.productId
          ? variantsByProduct[items[stockModalIndex].productId]?.find((v) => v.id === items[stockModalIndex]?.variantId)?.name ?? null
          : null}
        warehouseId={effectiveWarehouseId || null}
        requestedQty={stockModalIndex !== null ? Number(items[stockModalIndex]?.quantity) || 0 : 0}
      />

      {pendingDraft && (
        <div className="mb-4 flex flex-wrap items-center gap-3 bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 rounded-xl px-4 py-3">
          <RotateCcw className="w-4 h-4 text-primary-500 shrink-0" />
          <p className="text-sm text-primary-900 dark:text-primary-200 min-w-0 flex-1">
            Quedó una orden de pedido sin terminar
            {pendingDraft.customerName ? ` de ${pendingDraft.customerName}` : ''}
            {pendingDraft.itemCount > 0
              ? ` con ${pendingDraft.itemCount} ${pendingDraft.itemCount === 1 ? 'ítem' : 'ítems'}`
              : ''}.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" size="sm" onClick={restoreDraft}>Restaurar</Button>
            <button
              type="button"
              onClick={discardDraft}
              className="flex items-center gap-1 text-xs text-primary-500 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-200 px-2 py-1.5 rounded-lg hover:bg-primary-100 dark:hover:bg-primary-900/40 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Descartar
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end mb-3">{layoutSwitch}</div>

      <form onSubmit={(e) => { e.preventDefault(); runSubmit(submitAction); }}>
        {timeSurcharge.active && (
          <div className="mb-3 flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 text-xs font-medium text-amber-700 dark:text-amber-300">
            <Clock className="w-4 h-4 flex-shrink-0" />
            Recargo por horario activo: los precios se cargan con +{formatNumber(timeSurcharge.pct)} % ({timeSurcharge.from} a {timeSurcharge.to}).
          </div>
        )}
        {effectiveLayout === 'counter' ? (
          <InvoiceCounterLayout
            customers={customers}
            customerId={customerId}
            selectedCustomer={selectedCustomer}
            onCustomerChange={onCustomerChange}
            customerError={errors.customerId?.message}
            buyerFields={buyerFields(true)}
            currency={currency}
            warehouses={warehouses}
            effectiveWarehouseId={effectiveWarehouseId}
            onWarehouseChange={(v) => setResolvedWarehouseId(v || null)}
            saleCondition={saleCondition}
            onSaleConditionChange={(cc) => handlePaymentTermsChange(cc ? 'CUENTA_CORRIENTE' : 'Contado')}
            products={products}
            fields={fields}
            items={layoutItems}
            itemsError={errors.items?.message}
            findProduct={findProduct}
            variantsByProduct={variantsByProduct}
            stockFor={stockFor}
            onShowStock={setStockModalIndex}
            renderItemDetail={renderItemDetail}
            calcItemAmounts={calcItemAmounts}
            onAddProduct={handleBarcodeAdd}
            onQuantityChange={handleQuantityChange}
            onPriceChange={handleCounterPriceChange}
            onTaxRateChange={(index, taxRate) => setValue(`items.${index}.taxRate`, taxRate, { shouldDirty: true, shouldValidate: true })}
            onLineTotalChange={handleLineTotalChange}
            onVariantChange={handleVariantChange}
            onRemoveItem={remove}
            onOpenCatalog={() => setShowCatalog(true)}
            totals={totals}
            grandTotal={grandTotal}
            discountType={discountType}
            discountValue={discountValue}
            onDiscountChange={setGlobalDiscount}
            payment={counterPayment}
            onPaymentChange={(patch) => setCounterPayment((prev) => ({ ...prev, ...patch }))}
            cashRegisters={cashRegisters}
            bankAccounts={bankAccounts}
            submitLabels={isOffline()
              ? { cc: 'Guardar sin conexión', pay: 'Guardar sin conexión' }
              : { cc: 'Confirmar a cuenta corriente', pay: 'Cobrar y confirmar' }}
            lastSaleLinks={{
              print: (opId) => `/print/orden-pedido/${opId}`,
              detail: (opId) => (opId ? `/orden-pedidos/${opId}` : '/ventas-pendientes'),
              detailLabel: 'Ver orden',
            }}
            isLoading={isLoading}
            onSubmit={submitCounter}
            onSaveDraft={() => runSubmit('draft')}
            onCancel={() => setShowExitConfirm(true)}
            lastSale={lastSale}
            onDismissLastSale={() => setLastSale(null)}
          />
        ) : effectiveLayout === 'fast' ? (
          <InvoiceFastLayout
            customers={customers}
            customerId={customerId}
            selectedCustomer={selectedCustomer}
            onCustomerChange={onCustomerChange}
            customerError={errors.customerId?.message}
            buyerFields={buyerFields()}
            docLabel="Orden de pedido"
            docNoun="la orden"
            currency={currency}
            showIssueDate={false}
            dueDateLabel="Fecha de entrega (opcional)"
            metaExtra={currencyFields}
            paymentTermsValue={paymentTermsValue}
            paymentTermsOptions={PAYMENT_TERMS_OPTIONS}
            onPaymentTermsChange={handlePaymentTermsChange}
            saleCondition={saleCondition}
            stockBehavior={stockBehavior}
            onStockBehaviorChange={(next) => setValue('stockBehavior', next)}
            warehouses={warehouses}
            warehouseId={resolvedWarehouseId ?? ''}
            effectiveWarehouseId={effectiveWarehouseId}
            onWarehouseChange={(v) => setResolvedWarehouseId(v || null)}
            register={register as unknown as (name: string) => UseFormRegisterReturn}
            products={products}
            fields={fields}
            items={layoutItems}
            itemErrors={layoutItemErrors}
            itemsError={errors.items?.message}
            findProduct={findProduct}
            variantsByProduct={variantsByProduct}
            stockFor={stockFor}
            onShowStock={setStockModalIndex}
            renderLotPicker={renderLotPicker}
            renderItemDetail={renderItemDetail}
            calcItemAmounts={calcItemAmounts}
            itemDiscountPct={itemDiscountPct}
            onProductChange={handleProductChange}
            onVariantChange={handleVariantChange}
            onAddProduct={handleBarcodeAdd}
            onQuantityChange={handleQuantityChange}
            onItemDiscountChange={handleItemDiscountChange}
            onLineTotalChange={handleLineTotalChange}
            onRemoveItem={remove}
            onOpenCatalog={() => setShowCatalog(true)}
            barcodeSlot={<BarcodeProductInput ref={barcodeRef} products={products} onAdd={handleBarcodeAdd} />}
            discountType={discountType}
            discountValue={discountValue}
            hasPerItemDiscount={hasPerItemDiscount}
            onGlobalDiscountChange={setGlobalDiscount}
            totals={totals}
            grandTotal={grandTotal}
            priceEditMode={priceEditMode}
            onPriceEditModeChange={choosePriceEditMode}
            actions={renderFormActions('inline')}
            paymentToggle={paymentToggle}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">

          {/* ── Left column: items + notes ── */}
          <div className="space-y-4 min-w-0">
            {/* Items card */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-700">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider">Ítems</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCatalog(true)}
                    className="flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 transition-colors px-2.5 py-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Buscar producto
                  </button>
                  <BarcodeProductInput ref={barcodeRef} products={products} onAdd={handleBarcodeAdd} />
                </div>
              </div>

              <div className="px-5 py-3">
                {/* Column headers */}
                <div className="hidden md:grid grid-cols-[2fr_3fr_72px_104px_60px_128px_32px] gap-3 pb-2 mb-1 border-b border-slate-100 dark:border-slate-700">
                  {['Producto', 'Descripción', 'Cant.', 'Precio unit.', 'IVA %', 'Total', ''].map((h) => (
                    <span key={h} className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{h}</span>
                  ))}
                </div>

                {/* Item rows */}
                <div className="divide-y divide-slate-100 dark:divide-slate-700">
                  {fields.map((field, index) => {
                    const staleness = getPriceStaleness(items[index]?.productId);
                    return (
                    <div
                      key={field.id}
                      id={`invoice-item-${index}`}
                      className="grid grid-cols-1 md:grid-cols-[2fr_3fr_72px_104px_60px_128px_32px] gap-3 items-start py-3"
                    >
                      {/* Product */}
                      <div>
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">Producto</label>
                        <ProductSearchSelect
                          products={products}
                          value={items[index]?.productId || ''}
                          onChange={(value, picked) => handleProductChange(index, value, picked)}
                          optional
                          serverSearch
                          stockWarehouseId={effectiveWarehouseId || undefined}
                        />
                        {/* Disponible en el depósito y variante de la fila, antes de guardar. */}
                        {renderStockBadge(index)}
                        {items[index]?.productId && (variantsByProduct[items[index].productId!]?.length ?? 0) > 0 && (
                          <select
                            className="mt-1 w-full border border-violet-200 dark:border-violet-700 rounded-lg px-2 py-1 text-xs bg-violet-50 dark:bg-violet-900/20 text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500"
                            value={items[index]?.variantId ?? ''}
                            onChange={(e) => handleVariantChange(index, e.target.value)}
                          >
                            <option value="">— Sin variante —</option>
                            {(variantsByProduct[items[index].productId!] ?? []).map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name} ({v.sku})
                              </option>
                            ))}
                          </select>
                        )}
                        {renderLotPicker(index)}
                      </div>

                      {/* Description */}
                      <div>
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">Descripción *</label>
                        <Input
                          placeholder="Descripción del ítem"
                          {...register(`items.${index}.description`)}
                          error={errors.items?.[index]?.description?.message}
                        />
                        {renderItemDetail(index)}
                      </div>

                      {/* Quantity */}
                      <div>
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">Cantidad</label>
                        <Input
                          type="number"
                          step="1"
                          min="1"
                          placeholder="1"
                          {...register(`items.${index}.quantity`)}
                          error={errors.items?.[index]?.quantity?.message}
                          onKeyDown={index === fields.length - 1 ? (e) => {
                            if (e.key === 'Tab' && !e.shiftKey) {
                              e.preventDefault();
                              appendItem();
                            }
                          } : undefined}
                        />
                      </div>

                      {/* Unit price */}
                      <div>
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">Precio unit.</label>
                        <div className={clsx(
                          'relative rounded-lg',
                          staleness === 2 && 'ring-2 ring-red-400 dark:ring-red-500',
                          staleness === 1 && 'ring-2 ring-amber-400 dark:ring-amber-400',
                        )}>
                          <Input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="0.00"
                            {...register(`items.${index}.unitPrice`)}
                            error={errors.items?.[index]?.unitPrice?.message}
                          />
                          {staleness > 0 && (
                            <span
                              className={clsx(
                                'absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full border border-white dark:border-slate-800',
                                staleness === 2 ? 'bg-red-500' : 'bg-amber-400',
                              )}
                              title={staleness === 2
                                ? `Precio sin actualizar hace más de ${priceSettings.stalePriceWarnDays2} días`
                                : `Precio sin actualizar hace más de ${priceSettings.stalePriceWarnDays1} días`
                              }
                            />
                          )}
                        </div>
                      </div>

                      {/* Tax rate */}
                      <div>
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">IVA %</label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          {...register(`items.${index}.taxRate`)}
                        />
                      </div>

                      {/* Total — neto del descuento + IVA; editable, ajusta el unitario */}
                      <div className="text-right">
                        <label className="block md:hidden text-xs text-slate-400 dark:text-slate-500 mb-1">Total</label>
                        <LineTotalInput
                          value={calcItemAmounts(index).total}
                          onChange={(v) => handleLineTotalChange(index, v)}
                        />
                        {calcItemAmounts(index).discount > 0 && (
                          <span className="block text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight mt-0.5">
                            -{formatCurrency(calcItemAmounts(index).discount, currency)} ({itemDiscountPct(index).toFixed(2).replace(/\.?0+$/, '')}%)
                          </span>
                        )}
                      </div>

                      {/* Remove */}
                      <div className="flex justify-end md:pt-1.5">
                        {fields.length > 1 && (
                          <button
                            type="button"
                            onClick={() => remove(index)}
                            className="p-1.5 rounded-lg text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors duration-150"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>

                {/* Add item button */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-700 mt-2">
                  <button
                    type="button"
                    onClick={appendItem}
                    className="flex items-center gap-2 text-sm text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 font-medium transition-colors duration-150 py-1"
                  >
                    <Plus className="w-4 h-4" />
                    Agregar ítem
                    <kbd className="ml-1 text-[11px] font-mono font-normal text-primary-400 dark:text-primary-300 bg-primary-50 dark:bg-primary-900/30 px-1 py-0.5 rounded border border-primary-100 dark:border-primary-800 leading-none">Alt+A</kbd>
                  </button>
                  {errors.items?.message && (
                    <p className="text-xs text-red-500 mt-1">{errors.items.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Discount */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Descuento</p>
                  {hasPerItemDiscount ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                      Esta orden tiene descuentos distintos por línea. Si cargás un valor acá, se aplica a todos los ítems.
                    </p>
                  ) : totals.discountAmount > 0 && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {discountType === '%'
                        ? `${discountValue}% sobre el subtotal`
                        : `Importe fijo — equivale a ${globalDiscountPct.toFixed(2)}% por ítem`}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {/* Type toggle */}
                  <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-600 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setGlobalDiscount('%', discountValue)}
                      className={`px-3 py-2 transition-colors ${discountType === '%' ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400' : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                    >%</button>
                    <button
                      type="button"
                      onClick={() => setGlobalDiscount('$', discountValue)}
                      className={`px-3 py-2 border-l border-slate-200 dark:border-slate-600 transition-colors ${discountType === '$' ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400' : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                    >$</button>
                  </div>
                  {/* Value input */}
                  <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-600 focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-primary-500 transition-shadow w-36">
                    <input
                      type="number"
                      min={0}
                      max={discountType === '%' ? 100 : undefined}
                      step={0.01}
                      value={discountValue || ''}
                      onChange={(e) => setGlobalDiscount(discountType, Number(e.target.value) || 0)}
                      placeholder="0"
                      className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none min-w-0"
                    />
                    <span className="flex items-center px-3 text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-700 border-l border-slate-200 dark:border-slate-600 select-none">
                      {discountType}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
              <Textarea
                label="Notas internas"
                placeholder="Condiciones de entrega, aclaraciones..."
                {...register('notes')}
                rows={3}
              />
            </div>
          </div>

          {/* ── Right column: sticky metadata + totals + actions ── */}
          <div className="lg:sticky lg:top-6 space-y-4">
            {/* Metadata card */}
            <div id="invoice-meta" className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Cliente</label>
                  <button
                    type="button"
                    onClick={() => setShowCreateCustomer(true)}
                    className="flex items-center gap-1 text-xs text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Nuevo cliente
                  </button>
                </div>
                <CustomerSearchSelect
                  customers={customers}
                  value={customerId}
                  onChange={onCustomerChange}
                  clearLabel="Sin cliente (consumidor final)"
                  error={errors.customerId?.message}
                  searchParams={{ isActive: true }}
                  serverSearch
                />
                {!customerId && <div className="mt-3">{buyerFields()}</div>}
              </div>

              <Input
                label="Fecha de entrega (opcional)"
                type="date"
                {...register('dueDate')}
              />

              <Select
                label="Condición de venta"
                options={PAYMENT_TERMS_OPTIONS}
                value={paymentTermsValue}
                onChange={handlePaymentTermsChange}
              />

              {currencyFields}

              {/* Stock behavior */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded text-primary-600 border-slate-300 dark:border-slate-600 focus:ring-primary-500 dark:bg-slate-700"
                  checked={stockBehavior === 'DISCOUNT'}
                  onChange={(e) => setValue('stockBehavior', e.target.checked ? 'DISCOUNT' : 'RESERVE')}
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">Descontar stock al crear</span>
                <span className="ml-auto">
                  <span title={stockBehavior === 'DISCOUNT' ? 'El stock se descuenta inmediatamente al crear la orden.' : 'El stock se reserva al crear. Se descuenta al confirmar la entrega por remito.'}><Info className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" /></span>
                </span>
              </label>

              {/* Depósito de stock — elegible siempre que haya más de uno
                  (aplica tanto a descuento inmediato como a reserva) */}
              {(warehouses.length > 1 || hasDefaultWarehouse === false) && (
                <Select
                  label={stockBehavior === 'DISCOUNT' ? 'Depósito donde descontar *' : 'Depósito donde reservar'}
                  options={[{ value: '', label: 'Seleccioná un depósito' }, ...warehouses.map((w) => ({ value: w.id, label: w.isDefault ? `${w.name} (por defecto)` : w.name }))]}
                  value={resolvedWarehouseId || ''}
                  onChange={(v) => setResolvedWarehouseId(v || null)}
                />
              )}

            </div>

            {/* Totals */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Calculator className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Resumen</span>
              </div>
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 dark:text-slate-400">Subtotal</span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                    {formatCurrency(totals.subtotal, currency)}
                  </span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-emerald-600 dark:text-emerald-400">Descuento</span>
                    <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                      -{formatCurrency(totals.discountAmount, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 dark:text-slate-400">IVA</span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                    {formatCurrency(totals.taxAmount, currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-2.5 border-t border-slate-200 dark:border-slate-700 mt-1">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">Total</span>
                  <span className="text-base font-bold text-primary-600 dark:text-primary-400 tabular-nums">
                    {formatCurrency(grandTotal, currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Register payment at creation — hidden for CC/deferred */}
            {paymentToggle && (
              <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
                {paymentToggle}
              </div>
            )}

            {/* Actions */}
            {renderFormActions('stacked')}
          </div>

        </div>
        )}
      </form>

      <PaymentModal
        open={createdOp !== null}
        onClose={() => {
          pendingCounterSaleRef.current = null;
          if (createdOp) navigate(`/orden-pedidos/${createdOp.id}`);
          setCreatedOp(null);
        }}
        onSubmit={handlePaymentConfirm}
        remaining={Number(createdOp?.total ?? 0)}
        currency={createdOp?.currency ?? 'ARS'}
        isLoading={isPaymentLoading}
        title="Registrar pago"
        defaultPaymentMethod={paymentDefaultMethod}
      />

      <ConfirmDialog
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        onConfirm={() => navigate(backTo)}
        variant="warning"
        title="¿Salir sin guardar?"
        message={isLocalDraftMode
          ? 'La carga queda guardada en este navegador por 24 horas: al volver a "Nueva orden de pedido" vas a poder restaurarla.'
          : 'Los cambios que no hayas guardado se perderán.'}
        confirmText="Salir"
        cancelText="Seguir editando"
      />

      <Modal isOpen={stockWarnings.length > 0} onClose={() => setStockWarnings([])} size="sm">
        <div className="flex flex-col items-center text-center">
          <div className="p-3 rounded-full bg-red-100 dark:bg-red-900/30 mb-4">
            <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">Sin stock suficiente</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            No hay stock disponible para completar la venta de los siguientes productos:
          </p>
          <div className="w-full mb-5 text-left">
            <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider pb-1 border-b border-slate-100 dark:border-slate-700 mb-2">
              <span className="col-span-1">Producto</span>
              <span className="text-right">Pedido</span>
              <span className="text-right">Disponible</span>
            </div>
            {stockWarnings.map((w, i) => (
              <div key={i} className="grid grid-cols-3 gap-2 text-sm py-1.5 border-b border-slate-50 dark:border-slate-800 last:border-0">
                <span className="col-span-1 font-medium text-slate-800 dark:text-slate-200 truncate" title={w.productName}>{w.productName}</span>
                <span className="text-right tabular-nums text-slate-600 dark:text-slate-300">{w.requested}</span>
                <span className="text-right tabular-nums text-red-600 dark:text-red-400 font-semibold">{w.available <= 0 ? '0' : w.available.toFixed(2).replace(/\.00$/, '')}</span>
              </div>
            ))}
          </div>
          <Button className="w-full justify-center" onClick={() => setStockWarnings([])}>
            Volver y corregir
          </Button>
        </div>
      </Modal>

      <CreateCustomerModal
        isOpen={showCreateCustomer}
        onClose={() => setShowCreateCustomer(false)}
        onCreated={(newCustomer) => {
          setCustomers((prev) => [...prev, newCustomer]);
          setCustomerCache((prev) => ({ ...prev, [newCustomer.id]: newCustomer }));
          setValue('customerId', newCustomer.id);
          setShowCreateCustomer(false);
        }}
      />

      <ProductCatalogModal
        isOpen={showCatalog}
        onClose={() => setShowCatalog(false)}
        products={products}
        onAdd={handleBarcodeAdd}
        currency={currency}
      />
    </div>
  );
}
