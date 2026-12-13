/**
 * Rótulos en castellano de los códigos internos que terminan en textos que ve
 * el usuario (descripciones de movimientos de cuenta corriente, banco, mails).
 * Antes se interpolaba el enum crudo: «Pago BANK_TRANSFER - FACTURA_A …».
 */

export const INVOICE_TYPE_LABELS: Record<string, string> = {
  FACTURA_A: 'Factura A',
  FACTURA_B: 'Factura B',
  FACTURA_C: 'Factura C',
  NOTA_CREDITO_A: 'Nota de Crédito A',
  NOTA_CREDITO_B: 'Nota de Crédito B',
  NOTA_CREDITO_C: 'Nota de Crédito C',
  NOTA_DEBITO_A: 'Nota de Débito A',
  NOTA_DEBITO_B: 'Nota de Débito B',
  NOTA_DEBITO_C: 'Nota de Débito C',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia bancaria',
  CHECK: 'Cheque',
  CARD: 'Tarjeta',
  MERCADO_PAGO: 'Mercado Pago',
  COMPENSACION: 'Saldo a favor',
  MIXED: 'Varios medios',
};

export const invoiceTypeLabel = (type: string | null | undefined): string =>
  (type && INVOICE_TYPE_LABELS[type]) || type || '';

export const paymentMethodLabel = (method: string | null | undefined): string =>
  (method && PAYMENT_METHOD_LABELS[method]) || method || '';

// Los tipos de comprobante son inconfundibles y se reemplazan donde estén.
// Los medios de pago (CASH, CARD…) podrían coincidir con un nombre de cliente
// en mayúscula, así que solo se traducen en las dos posiciones donde los
// escribía el sistema: «Pago CASH - …» y «Pago a cuenta …: ARS 100.00 (CASH)».
const INVOICE_TYPE_RE = new RegExp(`\\b(${Object.keys(INVOICE_TYPE_LABELS).join('|')})\\b`, 'g');
const METHODS = Object.keys(PAYMENT_METHOD_LABELS).join('|');
const PAYMENT_PREFIX_RE = new RegExp(`^(Pago|Devolución) (${METHODS}) - `);
const PAYMENT_SUFFIX_RE = new RegExp(`\\((${METHODS})\\)$`);

/**
 * Traduce una descripción guardada con códigos internos. Se aplica al leer,
 * así los movimientos viejos se ven bien sin migrar datos. Idempotente: un
 * texto ya traducido no cambia.
 */
export function humanizeDescription(text: string | null | undefined): string | null {
  if (text == null) return null;
  return text
    .replace(/^Cancelled: /, 'Anulación ')
    .replace(PAYMENT_PREFIX_RE, (_m, verb, method) => `${verb} ${PAYMENT_METHOD_LABELS[method]} - `)
    .replace(PAYMENT_SUFFIX_RE, (_m, method) => `(${PAYMENT_METHOD_LABELS[method]})`)
    .replace(INVOICE_TYPE_RE, (code) => INVOICE_TYPE_LABELS[code]);
}
