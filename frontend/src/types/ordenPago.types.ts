import type { PaymentMethod } from './recibo.types';
import type { Currency } from './invoice.types';
import type { Supplier, RetentionBase } from './supplier.types';
import type { Purchase, RetentionType } from './purchase.types';

export type OrdenPagoStatus = 'EMITTED' | 'PAID' | 'CANCELLED';

export type SupplierMovementType = 'DEBIT' | 'CREDIT';

export interface OrdenPagoItem {
  id: string;
  ordenPagoId: string;
  purchaseId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
  purchase?: Pick<Purchase, 'id' | 'number' | 'total' | 'date'> & { paidAmount: number };
  invoice?: { id: string; number: string; type: string; amount: number; status: string; date?: string | null; currency?: string };
}

export interface PendingPurchaseInvoice {
  id: string;
  number: string;
  type: string;
  amount: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  dueDate: string | null;
  paymentMethod: string;
  purchaseId: string | null;
  purchaseNumber: string | null;
  purchaseDate: string | null;
  currency: string;
  paidAmount?: number; // ya imputado por OP pagadas (saldo = amount - paidAmount)
}

/** Forma de pago de la OP. Su suma es el neto (amount - retentionAmount). */
export interface OrdenPagoPayment {
  id: string;
  ordenPagoId: string;
  method: PaymentMethod;
  amount: number;
  cashRegisterId: string | null;
  cashRegisterName?: string | null;
  bankAccountId?: string | null;
  bankAccountName?: string | null;
  bank: string | null;
  reference: string | null;
}

/** Forma de pago a cargar al crear la OP (los cheques van aparte). */
export interface CreateOrdenPagoPaymentDTO {
  method: Exclude<PaymentMethod, 'CHECK'>;
  amount: number;
  cashRegisterId?: string | null;
  bankAccountId?: string | null;
  bank?: string | null;
  reference?: string | null;
}

export interface OrdenPago {
  id: string;
  number: string;
  supplierId: string;
  // El detalle trae además los datos de contacto y el código (impresión).
  supplier?: Pick<Supplier, 'id' | 'name' | 'cuit'>
    & Partial<Pick<Supplier, 'code' | 'address' | 'city' | 'phone' | 'email' | 'taxCondition'>>;
  userId: string;
  user?: { id: string; name: string };
  cashRegisterId: string | null;
  cashRegister?: { id: string; name: string } | null;
  companyId: string;
  date: string;
  amount: number;
  currency: Currency;
  exchangeRate: number;
  /** El método si se pagó con uno solo; MIXED si se combinaron varios (ver `payments`). */
  paymentMethod: PaymentMethod | 'MIXED';
  reference: string | null;
  bank: string | null;
  checkDueDate: string | null;
  notes: string | null;
  status: OrdenPagoStatus;
  // Total retenido: `amount` es el bruto imputado a las facturas y el egreso
  // real de caja/banco es `amount - retentionAmount`.
  retentionAmount: number;
  items: OrdenPagoItem[];
  cheques?: OrdenPagoCheque[];
  ajustes?: OrdenPagoAjuste[];
  retenciones?: OrdenPagoRetencion[];
  /** Desglose por forma de pago (efectivo, transferencia, cheques…). */
  payments?: OrdenPagoPayment[];
  /**
   * Excedente pagado por encima de lo imputado a las facturas (derivado de
   * `amount`). Al pagar la orden se convirtió en crédito interno a favor
   * nuestro en la cuenta del proveedor.
   */
  onAccountAmount?: number;
  createdAt: string;
  updatedAt: string;
}

// Retención practicada al pagar. No reduce la deuda con el proveedor: la
// factura se cancela por el bruto y el importe queda como impuesto a depositar.
export interface OrdenPagoRetencion {
  id: string;
  ordenPagoId: string;
  supplierRetentionId: string | null;
  type: RetentionType;
  jurisdiction: string | null;
  base: RetentionBase;
  baseAmount: number;
  percentage: number;
  amount: number;
  arcaImpuesto: string | null;
  arcaRegimen: string | null;
  certificate: string | null;
  notes: string | null;
}

export interface CreateOrdenPagoRetencionDTO {
  supplierRetentionId?: string | null;
  type: RetentionType;
  jurisdiction?: string | null;
  base: RetentionBase;
  baseAmount: number;
  percentage: number;
  amount: number;
  arcaImpuesto?: string | null;
  arcaRegimen?: string | null;
  notes?: string | null;
}

export interface OrdenPagoCheque {
  id: string;
  number: string;
  type: string;
  checkNumber: string | null;
  bank: string | null;
  amount: number;
  dueDate: string | null;
  status: string;
}

export type OrdenPagoAjusteType = 'SUMA' | 'RESTA';

export interface OrdenPagoAjuste {
  id: string;
  ordenPagoId: string;
  accountId: string | null;
  accountCode: string | null;
  description: string;
  type: OrdenPagoAjusteType;
  amount: number;
}

export type SupplierMovementKind =
  | 'FC' | 'NC' | 'ND' | 'OP' | 'NOTE' | 'RETENTION' | 'PURCHASE' | 'ADJUSTMENT' | 'OTHER';

export interface SupplierAccountMovement {
  id: string;
  supplierId: string;
  ordenPagoId: string | null;
  purchaseId: string | null;
  purchaseInvoiceId: string | null;
  type: SupplierMovementType;
  amount: number;
  currency: string;
  balance: number;
  description: string | null;
  companyId: string;
  createdAt: string;
  updatedAt: string;
  kind?: SupplierMovementKind;
  docNumber?: string | null;
  docDate?: string | null; // fecha del comprobante de origen (createdAt = fecha imputable)
}

export interface SupplierAccount {
  balance: Record<string, number>; // saldo por moneda, p.ej. { ARS: 1000, USD: 50 } — nunca se netean entre sí
  openingBalance: Record<string, number>; // saldo por moneda previo a dateFrom ({} si no hay filtro de fecha)
  data: SupplierAccountMovement[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SupplierMovementFilters {
  page?: number;
  limit?: number;
  type?: SupplierMovementType;
  kinds?: SupplierMovementKind[];
  currency?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface CreateOrdenPagoItemDTO {
  purchaseInvoiceId: string;
  amount: number;
}

export interface CreateOrdenPagoChequePropioDTO {
  chequeraId?: string;
  checkNumber?: string;
  bank?: string;
  amount: number;
  dueDate?: string;
}

export interface CreateOrdenPagoAjusteDTO {
  accountId?: string | null;
  accountCode?: string | null;
  description: string;
  type: OrdenPagoAjusteType;
  amount: number;
}

export interface CreateOrdenPagoDTO {
  supplierId: string;
  cashRegisterId?: string;
  date?: string;
  currency?: Currency;
  exchangeRate?: number;
  /** Formato anterior (un solo método). Con `payments` se deriva en el backend. */
  paymentMethod?: PaymentMethod;
  /** Formas de pago: su suma + los cheques tiene que dar el neto a pagar. */
  payments?: CreateOrdenPagoPaymentDTO[];
  reference?: string;
  bank?: string;
  checkDueDate?: string;
  notes?: string;
  items: CreateOrdenPagoItemDTO[];
  amount?: number;  // pago a cuenta (sin facturas)
  /**
   * Excedente pagado por encima de lo imputado a las facturas. Al pagar la
   * orden genera un crédito interno (saldo a favor nuestro) en la cuenta del
   * proveedor, imputable a facturas futuras.
   */
  onAccountAmount?: number;
  ajustes?: CreateOrdenPagoAjusteDTO[];
  retenciones?: CreateOrdenPagoRetencionDTO[];
  chequesEnCartera?: string[];
  chequesPropios?: CreateOrdenPagoChequePropioDTO[];
}

// ── Imputación manual de cuenta corriente (fuera del flujo de OP) ──────────

/** Débito pendiente: FC/ND de compra, o nota de débito interna (`source: 'MOVEMENT'`). */
export interface OpenDebitItem {
  source: 'INVOICE' | 'MOVEMENT';
  purchaseInvoiceId?: string;
  movementId?: string;
  number: string;
  type: string;
  currency: string;
  amount: number;
  appliedTotal: number;
  balance: number;
  dueDate: string | null;
}

export interface OpenCreditItem {
  source: 'INVOICE' | 'MOVEMENT';
  purchaseInvoiceId?: string;
  movementId?: string;
  number: string;
  currency: string;
  amount: number;
  appliedTotal: number;
  balance: number;
  date: string;
}

export interface OpenAccountItems {
  debits: OpenDebitItem[];
  credits: OpenCreditItem[];
}

export interface CreateSupplierCcAdjustmentDTO {
  currency: string;
  description?: string;
  debits: { purchaseInvoiceId?: string; movementId?: string; amount: number }[];
  credits: { purchaseInvoiceId?: string; movementId?: string; amount: number }[];
  manualAmount?: number;
  /**
   * 'ARS' = los importes van en pesos y el backend los convierte a la moneda de
   * cada comprobante con `exchangeRate`. Es lo que usa la cuenta corriente, que
   * trabaja siempre en pesos.
   */
  amountCurrency?: 'ARS' | 'NATIVE';
  /** Cotización del día (pesos por dólar) usada para la conversión. */
  exchangeRate?: number;
}

export interface OrdenPagoFilters {
  page?: number;
  limit?: number;
  supplierId?: string;
  status?: OrdenPagoStatus;
  paymentMethod?: PaymentMethod;
  currency?: string;
  /** Número de orden o nombre del proveedor. */
  search?: string;
  onlyRetentions?: boolean;
  onlyOnAccount?: boolean;
  /** Deja las anuladas fuera del listado (los totales y las pestañas no cambian). */
  excludeCancelled?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

/**
 * Totales de TODO el filtro (no solo la página), en ARS: las órdenes en moneda
 * extranjera se convierten con su propia cotización. Ignoran el filtro de
 * estado, así que los contadores de las pestañas no se vacían al cambiarlas.
 */
export interface OrdenPagoSummary {
  paidArs: number;
  paidCount: number;
  pendingArs: number;
  pendingCount: number;
  retentionArs: number;
  retentionCount: number;
  onAccountArs: number;
  onAccountCount: number;
  statusCounts: { all: number; EMITTED: number; PAID: number; CANCELLED: number };
}

// Imputación manual de cuenta corriente ya registrada (para listarla / eliminarla).
export interface SupplierCcAdjustmentItem {
  id: string;
  side: 'DEBIT' | 'CREDIT';
  purchaseInvoiceId: string | null;
  movementId: string | null;
  amount: number | string;
  docNumber: string | null;
  docType: string | null;
  docCurrency: string | null;
}

export interface SupplierCcAdjustment {
  id: string;
  supplierId: string;
  currency: string;
  manualAmount: number | string;
  description: string | null;
  userName: string | null;
  createdAt: string;
  items: SupplierCcAdjustmentItem[];
}
