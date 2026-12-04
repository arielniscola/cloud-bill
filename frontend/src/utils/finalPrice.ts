/** Neto unitario (6 decimales) que, sumado el IVA, da exactamente `finalPrice`. */
export function unitPriceFromFinal(finalPrice: number, taxRate: number): number {
  return Math.round((finalPrice / (1 + (taxRate || 0) / 100)) * 1e6) / 1e6;
}

/** Precio final unitario (con IVA) que corresponde a un neto. */
export function finalFromUnitPrice(unitPrice: number, taxRate: number): number {
  return Math.round(unitPrice * (1 + (taxRate || 0) / 100) * 100) / 100;
}

/**
 * Unitario neto (6 decimales) para que el TOTAL de la línea (neto del descuento
 * + IVA) dé exactamente `lineTotal`.
 *
 * - `discountPct`: descuento de la línea (por ítem o global en %), fijo.
 * - `globalDiscountAmount` + `otherLinesBase`: descuento global en $. Ese monto
 *   se reparte en proporción al subtotal, así que el % de la línea depende de su
 *   propia base: con T = total sin IVA, S = base de las otras líneas y D = el
 *   descuento, la base b sale de b² + b(S − D − T) − T·S = 0 (raíz positiva).
 */
export function unitPriceFromLineTotal(opts: {
  lineTotal: number;
  quantity: number;
  taxRate: number;
  discountPct?: number;
  globalDiscountAmount?: number;
  otherLinesBase?: number;
}): number | null {
  const { lineTotal, quantity, taxRate } = opts;
  if (!(quantity > 0) || !(lineTotal >= 0)) return null;
  const T = lineTotal / (1 + (taxRate || 0) / 100);
  let base: number;
  if (opts.globalDiscountAmount && opts.globalDiscountAmount > 0) {
    const D = opts.globalDiscountAmount;
    const S = Math.max(opts.otherLinesBase ?? 0, 0);
    const k = S - D - T;
    base = (-k + Math.sqrt(k * k + 4 * T * S)) / 2;
  } else {
    const pct = opts.discountPct ?? 0;
    if (pct >= 100) return null;
    base = T / (1 - pct / 100);
  }
  return Math.round((base / quantity) * 1e6) / 1e6;
}
