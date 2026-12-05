// Fuente única de colores de estado. Un mismo código de estado se pinta igual
// en todas las pantallas (listados, detalles, ficha de cliente, reportes).
// Las etiquetas siguen viniendo de cada documento (constants.ts), porque
// varían en género ("Pagada"/"Pagado"); el color no.

export type StatusVariant = 'default' | 'success' | 'warning' | 'error' | 'info' | 'authorized';

/** Clases de la píldora por variante: fondo + texto + anillo, claro y oscuro. */
export const STATUS_VARIANT_CLASSES: Record<StatusVariant, string> = {
  default: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 ring-slate-200 dark:ring-slate-600',
  success: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 ring-emerald-200 dark:ring-emerald-800',
  warning: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 ring-amber-200 dark:ring-amber-800',
  error: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 ring-red-200 dark:ring-red-800',
  info: 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 ring-sky-200 dark:ring-sky-800',
  authorized: 'bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400 ring-violet-200 dark:ring-violet-800',
};

export const STATUS_DOT_CLASSES: Record<StatusVariant, string> = {
  default: 'bg-slate-400',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500',
  info: 'bg-sky-500',
  authorized: 'bg-violet-500',
};

/**
 * Significado de cada código, compartido por ventas, compras, stock y cheques:
 * gris = sin efecto / inactivo · celeste = en curso · violeta = autorizado por ARCA
 * · ámbar = falta algo (cobrar, pagar, entregar) · verde = completo · rojo = anulado/rechazado.
 */
export const STATUS_VARIANT: Record<string, StatusVariant> = {
  // sin efecto
  DRAFT: 'default',
  NOT_DELIVERED: 'default',
  RETURNED: 'default',
  EGRESADO: 'default',
  ENDOSADO: 'default',
  INACTIVE: 'default',
  // en curso
  ISSUED: 'info',
  SENT: 'info',
  CONFIRMED: 'info',
  EMITTED: 'info',
  DEPOSITED: 'info',
  EXECUTING: 'info',
  // ARCA
  AUTHORIZED: 'authorized',
  // falta algo
  PENDING: 'warning',
  PARTIALLY_PAID: 'warning',
  PARTIALLY_DELIVERED: 'warning',
  PARTIALLY_RECEIVED: 'warning',
  EXPIRED: 'warning',
  // completo
  PAID: 'success',
  ACCEPTED: 'success',
  APPROVED: 'success',
  DELIVERED: 'success',
  RECEIVED: 'success',
  CLEARED: 'success',
  CONVERTED: 'success',
  COMPLETED: 'success',
  ACTIVE: 'success',
  // anulado / rechazado
  CANCELLED: 'error',
  REJECTED: 'error',
  BOUNCED: 'error',
  FAILED: 'error',
};

/**
 * Variante para un código. `overrides` cubre los pocos casos en que el mismo
 * código significa otra cosa según el documento (p. ej. EMITTED: un recibo
 * emitido ya está cobrado; una orden de pago emitida todavía falta pagarla).
 */
export function statusVariant(
  status: string | null | undefined,
  overrides?: Partial<Record<string, StatusVariant>>,
): StatusVariant {
  if (!status) return 'default';
  return overrides?.[status] ?? STATUS_VARIANT[status] ?? 'default';
}

/** Para píldoras armadas a mano (listados compactos): mismas clases que <Badge>. */
export function statusPill(variant: StatusVariant): { cls: string; dot: string } {
  return { cls: STATUS_VARIANT_CLASSES[variant], dot: STATUS_DOT_CLASSES[variant] };
}

/** Atajo: clases de píldora a partir del código de estado. */
export function statusPillFor(
  status: string | null | undefined,
  overrides?: Partial<Record<string, StatusVariant>>,
): { cls: string; dot: string } {
  return statusPill(statusVariant(status, overrides));
}

/**
 * Mapa código → clases completas de píldora (color + anillo), para los lugares
 * que arman el <span> a mano o guardan la clase como dato (búsqueda global, dashboard).
 */
export function statusClassMap(
  codes: readonly string[],
  overrides?: Partial<Record<string, StatusVariant>>,
): Record<string, string> {
  return Object.fromEntries(
    codes.map((c) => [c, `${STATUS_VARIANT_CLASSES[statusVariant(c, overrides)]} ring-1 ring-inset`]),
  );
}

export function statusDotMap(
  codes: readonly string[],
  overrides?: Partial<Record<string, StatusVariant>>,
): Record<string, string> {
  return Object.fromEntries(codes.map((c) => [c, STATUS_DOT_CLASSES[statusVariant(c, overrides)]]));
}

/** Clases de píldora neutra, para el fallback de un código desconocido. */
export const STATUS_NEUTRAL_CLASSES = `${STATUS_VARIANT_CLASSES.default} ring-1 ring-inset`;
