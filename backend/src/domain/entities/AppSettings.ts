export type DefaultInvoiceType = 'AUTO' | 'FACTURA_A' | 'FACTURA_B' | 'FACTURA_C';
/** Copias del remito A4: dos por hoja, una hoja por copia o una sola copia. */
export type RemitoCopies = 'TWO_PER_PAGE' | 'ONE_PER_PAGE' | 'SINGLE';

export interface AppSettings {
  id: string;
  defaultBudgetCashRegisterId:  string | null;
  defaultInvoiceCashRegisterId: string | null;
  deadStockDays:                number;
  safetyStockDays:              number;
  stalePriceWarnDays1:          number;
  stalePriceWarnDays2:          number;
  companyTaxCondition:          string;
  printFormat:                  string;
  printFormatInvoice:           string;
  printFormatBudget:            string;
  printFormatOrdenPedido:       string;
  printFormatRemito:            string;
  printFormatRecibo:            string;
  printFormatCashMovement:      string;
  smtpHost:                     string | null;
  smtpPort:                     number;
  smtpUser:                     string | null;
  smtpPass:                     string | null;
  smtpFrom:                     string | null;
  smtpSecure:                   boolean;
  mpAccessToken:                string | null;
  mpPublicKey:                  string | null;
  mpWebhookSecret:              string | null;
  mpMode:                       'test' | 'production';
  mpPosId:                      string | null;
  defaultRegisterPaymentInvoice:     boolean;
  defaultRegisterPaymentOrdenPedido: boolean;
  /** Recargo por horario: se suma al precio de venta dentro de la ventana. */
  timeSurchargeEnabled:              boolean;
  timeSurchargeFrom:                 string;  // "HH:mm"
  timeSurchargeTo:                   string;  // "HH:mm" (puede ser menor que From: cruza medianoche)
  timeSurchargePct:                  number;
  /** Tipo de factura preseleccionado; 'AUTO' = según condición fiscal empresa/cliente. */
  defaultInvoiceType:                DefaultInvoiceType;
  /** Datos de impresión de comprobantes. */
  printWebsite:                      string | null;
  printEstablishment:                string | null;  // N° de establecimiento (IIBB)
  remitoCai:                         string | null;  // CAI del talonario de remitos R
  remitoCaiExpiry:                   string | null;  // 'YYYY-MM-DD'
  remitoCopies:                      RemitoCopies;
  /** Nombres y datos descriptivos se guardan en mayúscula (ver services/uppercaseTexts). */
  uppercaseTexts:                    boolean;
  createdAt: Date;
  updatedAt: Date;
  defaultBudgetCashRegister?:  { id: string; name: string } | null;
  defaultInvoiceCashRegister?: { id: string; name: string } | null;
}

export interface UpdateAppSettingsInput {
  defaultBudgetCashRegisterId?:  string | null;
  defaultInvoiceCashRegisterId?: string | null;
  deadStockDays?:                number;
  safetyStockDays?:              number;
  stalePriceWarnDays1?:          number;
  stalePriceWarnDays2?:          number;
  companyTaxCondition?:          string;
  printFormat?:                  string;
  printFormatInvoice?:           string;
  printFormatBudget?:            string;
  printFormatOrdenPedido?:       string;
  printFormatRemito?:            string;
  printFormatRecibo?:            string;
  printFormatCashMovement?:      string;
  smtpHost?:                     string | null;
  smtpPort?:                     number;
  smtpUser?:                     string | null;
  smtpPass?:                     string | null;
  smtpFrom?:                     string | null;
  smtpSecure?:                   boolean;
  mpAccessToken?:                string | null;
  mpPublicKey?:                  string | null;
  mpWebhookSecret?:              string | null;
  mpMode?:                       'test' | 'production';
  mpPosId?:                      string | null;
  defaultRegisterPaymentInvoice?:     boolean;
  defaultRegisterPaymentOrdenPedido?: boolean;
  timeSurchargeEnabled?:             boolean;
  timeSurchargeFrom?:                string;
  timeSurchargeTo?:                  string;
  timeSurchargePct?:                 number;
  defaultInvoiceType?:               DefaultInvoiceType;
  printWebsite?:                     string | null;
  printEstablishment?:               string | null;
  remitoCai?:                        string | null;
  remitoCaiExpiry?:                  string | null;
  remitoCopies?:                     RemitoCopies;
  uppercaseTexts?:                   boolean;
}
