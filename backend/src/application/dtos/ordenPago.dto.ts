import { z } from 'zod';

const paymentMethodSchema = z.enum(['CASH', 'BANK_TRANSFER', 'CHECK', 'CARD', 'MERCADO_PAGO', 'COMPENSACION']);

export const createOrdenPagoItemSchema = z.object({
  purchaseInvoiceId: z.string().min(1),
  amount: z.number().positive('El monto debe ser mayor a 0'),
});

// Ajuste al pago (descuento obtenido = RESTA, interés = SUMA). Referencia una
// cuenta del plan contable (opcional) y modifica el total a pagar.
export const ordenPagoAjusteSchema = z.object({
  accountId:   z.string().optional().nullable(),
  accountCode: z.string().optional().nullable(),
  description: z.string().min(1, 'El concepto es requerido'),
  type:        z.enum(['SUMA', 'RESTA']),
  amount:      z.number().positive('El monto debe ser mayor a 0'),
});

// Retención practicada al pagar. A diferencia de un ajuste RESTA, NO reduce el
// importe imputado a las facturas (la deuda se cancela por el bruto): solo baja
// el egreso de dinero y queda como impuesto a depositar en el reporte.
export const ordenPagoRetencionSchema = z.object({
  supplierRetentionId: z.string().optional().nullable(),
  type:                z.enum(['IIBB', 'GANANCIAS', 'IVA', 'SUSS', 'OTHER']),
  jurisdiction:        z.string().optional().nullable(),
  base:                z.enum(['NETO', 'IVA', 'BRUTO']),
  baseAmount:          z.number().min(0),
  percentage:          z.number().min(0).max(100),
  amount:              z.number().positive('El monto retenido debe ser mayor a 0'),
  // Códigos ARCA (SICORE) heredados de la config del proveedor
  arcaImpuesto:        z.string().optional().nullable(),
  arcaRegimen:         z.string().optional().nullable(),
  notes:               z.string().optional().nullable(),
});

// Cheque propio (EGRESO) a emitir desde una chequera al pagar
export const ordenPagoChequePropioSchema = z.object({
  chequeraId:  z.string().optional(),   // si se indica, hereda banco + N° del talonario
  checkNumber: z.string().optional(),   // N° manual (override del talonario)
  bank:        z.string().optional(),
  amount:      z.number().positive('El monto del cheque debe ser mayor a 0'),
  dueDate:     z.string().optional(),
});

// Forma de pago (una OP puede tener varias). Los cheques NO van acá: se mandan
// en chequesEnCartera / chequesPropios y suman como una forma de pago más.
export const ordenPagoPaymentSchema = z.object({
  method:         z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'MERCADO_PAGO', 'COMPENSACION']),
  amount:         z.number().positive('El importe de cada forma de pago debe ser mayor a 0'),
  cashRegisterId: z.string().optional().nullable(),   // solo CASH
  bankAccountId:  z.string().optional().nullable(),   // solo BANK_TRANSFER: cuenta propia que se debita
  bank:           z.string().optional().nullable(),
  reference:      z.string().optional().nullable(),
});

export const createOrdenPagoSchema = z.object({
  supplierId:     z.string().min(1, 'Proveedor requerido'),
  cashRegisterId: z.string().optional(),
  date:           z.string().optional(),
  currency:       z.enum(['ARS', 'USD']).default('ARS'),
  exchangeRate:   z.number().positive().default(1),
  // Método único (formato anterior). Con `payments` se deriva solo: el método
  // si hay uno, MIXED si hay varios.
  paymentMethod:  paymentMethodSchema.optional(),
  // Formas de pago: su suma + los cheques tiene que dar el neto a pagar.
  payments:       z.array(ordenPagoPaymentSchema).optional(),
  reference:      z.string().optional(),
  bank:           z.string().optional(),
  checkDueDate:   z.string().optional(),
  notes:          z.string().optional(),
  // Si no se seleccionan facturas, la OP es un "pago a cuenta" y se usa `amount`.
  items: z.array(createOrdenPagoItemSchema).optional().default([]),
  amount: z.number().positive('El importe debe ser mayor a 0').optional(),
  // Excedente: se le paga al proveedor MÁS que lo imputado a las facturas
  // seleccionadas. Al pagar la OP genera un crédito interno (saldo a favor
  // nuestro) en su cuenta corriente, imputable a facturas futuras.
  onAccountAmount: z.number().min(0).optional(),
  // Ajustes (descuentos / intereses) que modifican el total a pagar
  ajustes: z.array(ordenPagoAjusteSchema).optional().default([]),
  // Retenciones practicadas: reducen el egreso de dinero, no la imputación
  retenciones: z.array(ordenPagoRetencionSchema).optional().default([]),
  // Pago con cheques: ids de cheques de tercero en cartera a endosar + cheques propios a emitir
  chequesEnCartera: z.array(z.string()).optional(),
  chequesPropios:   z.array(ordenPagoChequePropioSchema).optional(),
}).refine(
  (d) => d.items.length > 0 || (typeof d.amount === 'number' && d.amount > 0),
  { message: 'Seleccioná al menos una factura o indicá un importe para el pago a cuenta', path: ['amount'] },
).refine(
  (d) => !!d.paymentMethod || (d.payments?.length ?? 0) > 0
    || (d.chequesEnCartera?.length ?? 0) > 0 || (d.chequesPropios?.length ?? 0) > 0,
  { message: 'Indicá al menos una forma de pago', path: ['payments'] },
);

export const ordenPagoQuerySchema = z.object({
  page:          z.coerce.number().default(1),
  limit:         z.coerce.number().default(20),
  supplierId:    z.string().optional(),
  status:        z.string().optional(),
  excludeCancelled: z.string().optional().transform((v) => v === 'true'),
  paymentMethod: z.string().optional(),
  currency:      z.string().optional(),
  search:        z.string().optional(),
  // Vienen como texto en la query: `z.coerce.boolean()` daría true también para "false".
  onlyRetentions: z.string().optional().transform((v) => v === 'true'),
  onlyOnAccount:  z.string().optional().transform((v) => v === 'true'),
  dateFrom:      z.string().optional(),
  dateTo:        z.string().optional(),
});

export type CreateOrdenPagoDTO = z.infer<typeof createOrdenPagoSchema>;
export type OrdenPagoQueryDTO  = z.infer<typeof ordenPagoQuerySchema>;

// Imputación manual de cuenta corriente (fuera del flujo de OP): cierra
// facturas/ND pendientes contra NC o pagos a cuenta sueltos del proveedor.
export const supplierCcAdjustmentDebitSchema = z.object({
  purchaseInvoiceId: z.string().optional(),
  movementId:        z.string().optional(),   // nota de débito interna
  amount:            z.number().positive('El monto debe ser mayor a 0'),
}).refine((d) => !!d.purchaseInvoiceId || !!d.movementId, {
  message: 'Cada débito debe referenciar una factura/ND o una nota de débito interna',
});

export const supplierCcAdjustmentCreditSchema = z.object({
  purchaseInvoiceId: z.string().optional(),
  movementId:        z.string().optional(),
  amount:            z.number().positive('El monto debe ser mayor a 0'),
}).refine((d) => !!d.purchaseInvoiceId || !!d.movementId, {
  message: 'Cada crédito debe referenciar una NC o un movimiento',
});

export const createSupplierCcAdjustmentSchema = z.object({
  currency:     z.enum(['ARS', 'USD']).default('ARS'),
  description:  z.string().optional(),
  debits:       z.array(supplierCcAdjustmentDebitSchema).optional().default([]),
  credits:      z.array(supplierCcAdjustmentCreditSchema).optional().default([]),
  manualAmount: z.number().min(0).optional(),
  // Imputación en pesos: los `amount` de arriba vienen expresados en ARS y el
  // repositorio los convierte a la moneda de cada comprobante con `exchangeRate`.
  // Sin estos campos se mantiene el comportamiento viejo (importes ya en la
  // moneda del comprobante), que es lo que sigue usando la Orden de Pago.
  amountCurrency: z.enum(['ARS', 'NATIVE']).optional(),
  exchangeRate:   z.number().positive().optional(),
}).refine(
  (d) => d.debits.length > 0 || d.credits.length > 0 || (d.manualAmount ?? 0) > 0,
  { message: 'Seleccioná al menos un comprobante para imputar' },
).refine(
  // Imputar en pesos sin cotización daría importes convertidos por 1.
  (d) => d.amountCurrency !== 'ARS' || (d.exchangeRate ?? 0) > 0,
  { message: 'Falta la cotización para imputar en pesos', path: ['exchangeRate'] },
);

export type CreateSupplierCcAdjustmentDTO = z.infer<typeof createSupplierCcAdjustmentSchema>;
