import { injectable } from 'tsyringe';
import { IAppSettingsRepository } from '../../../domain/repositories/IAppSettingsRepository';
import { AppSettings, UpdateAppSettingsInput } from '../../../domain/entities/AppSettings';
import prisma from '../prisma';
import { columnExists } from '../columnExists';

// Las columnas defaultRegisterPayment* llegan con la migración 20260918120000;
// si todavía no se aplicó, la lectura cae en `false` y la escritura se saltea
// en vez de romper el guardado del resto de la configuración.
let hasRegisterPaymentColumns: boolean | null = null;
async function registerPaymentColumnsExist(): Promise<boolean> {
  if (hasRegisterPaymentColumns !== null) return hasRegisterPaymentColumns;
  const rows = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'app_settings' AND column_name = 'defaultRegisterPaymentInvoice'
    ) AS "exists"
  `;
  hasRegisterPaymentColumns = rows[0]?.exists ?? false;
  return hasRegisterPaymentColumns;
}

// Idem para el recargo por horario (migración 20260922120000).
let hasTimeSurchargeColumns: boolean | null = null;
async function timeSurchargeColumnsExist(): Promise<boolean> {
  if (hasTimeSurchargeColumns !== null) return hasTimeSurchargeColumns;
  const rows = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'app_settings' AND column_name = 'timeSurchargeEnabled'
    ) AS "exists"
  `;
  hasTimeSurchargeColumns = rows[0]?.exists ?? false;
  return hasTimeSurchargeColumns;
}

// Idem para el tipo de factura por defecto (migración 20261001120000).
let hasDefaultInvoiceTypeColumn: boolean | null = null;
async function defaultInvoiceTypeColumnExists(): Promise<boolean> {
  if (hasDefaultInvoiceTypeColumn !== null) return hasDefaultInvoiceTypeColumn;
  const rows = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'app_settings' AND column_name = 'defaultInvoiceType'
    ) AS "exists"
  `;
  hasDefaultInvoiceTypeColumn = rows[0]?.exists ?? false;
  return hasDefaultInvoiceTypeColumn;
}

@injectable()
export class PrismaAppSettingsRepository implements IAppSettingsRepository {
  async get(companyId = '00000000-0000-0000-0000-000000000001'): Promise<AppSettings | null> {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT
        s.*,
        bc.id   AS "budgetCashRegisterId",   bc.name   AS "budgetCashRegisterName",
        ic.id   AS "invoiceCashRegisterId",  ic.name   AS "invoiceCashRegisterName"
      FROM "app_settings" s
      LEFT JOIN "cash_registers" bc ON bc.id = s."defaultBudgetCashRegisterId"
      LEFT JOIN "cash_registers" ic ON ic.id = s."defaultInvoiceCashRegisterId"
      WHERE s.id = ${companyId}
      LIMIT 1
    `;
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id:                          r.id,
      deadStockDays:               Number(r.deadStockDays),
      safetyStockDays:             Number(r.safetyStockDays),
      stalePriceWarnDays1:         Number(r.stalePriceWarnDays1),
      stalePriceWarnDays2:         Number(r.stalePriceWarnDays2),
      companyTaxCondition:         r.companyTaxCondition,
      printFormat:                 r.printFormat,
      printFormatInvoice:          r.printFormatInvoice     ?? r.printFormat ?? 'A4',
      printFormatBudget:           r.printFormatBudget      ?? r.printFormat ?? 'A4',
      printFormatOrdenPedido:      r.printFormatOrdenPedido ?? r.printFormat ?? 'THERMAL_80MM',
      printFormatRemito:           r.printFormatRemito      ?? r.printFormat ?? 'A4',
      printFormatRecibo:           r.printFormatRecibo      ?? r.printFormat ?? 'A4',
      printFormatCashMovement:     r.printFormatCashMovement ?? 'A4',
      smtpHost:                    r.smtpHost,
      smtpPort:                    r.smtpPort != null ? Number(r.smtpPort) : null,
      smtpUser:                    r.smtpUser,
      smtpPass:                    r.smtpPass,
      smtpFrom:                    r.smtpFrom,
      smtpSecure:                  Boolean(r.smtpSecure),
      mpAccessToken:               r.mpAccessToken   ?? null,
      mpPublicKey:                 r.mpPublicKey     ?? null,
      mpWebhookSecret:             r.mpWebhookSecret ?? null,
      mpMode:                      (r.mpMode ?? 'test') as 'test' | 'production',
      mpPosId:                     r.mpPosId ?? null,
      defaultRegisterPaymentInvoice:     Boolean(r.defaultRegisterPaymentInvoice),
      defaultRegisterPaymentOrdenPedido: Boolean(r.defaultRegisterPaymentOrdenPedido),
      timeSurchargeEnabled:        Boolean(r.timeSurchargeEnabled),
      timeSurchargeFrom:           r.timeSurchargeFrom ?? '20:00',
      timeSurchargeTo:             r.timeSurchargeTo   ?? '23:59',
      timeSurchargePct:            r.timeSurchargePct != null ? Number(r.timeSurchargePct) : 0,
      defaultInvoiceType:          r.defaultInvoiceType ?? 'AUTO',
      printWebsite:                r.printWebsite       ?? null,
      printEstablishment:          r.printEstablishment ?? null,
      remitoCai:                   r.remitoCai          ?? null,
      remitoCaiExpiry:             r.remitoCaiExpiry    ?? null,
      remitoCopies:                r.remitoCopies       ?? 'TWO_PER_PAGE',
      uppercaseTexts:              Boolean(r.uppercaseTexts),
      defaultBudgetCashRegisterId:  r.defaultBudgetCashRegisterId ?? null,
      defaultInvoiceCashRegisterId: r.defaultInvoiceCashRegisterId ?? null,
      defaultBudgetCashRegister:   r.budgetCashRegisterId  ? { id: r.budgetCashRegisterId,  name: r.budgetCashRegisterName  } : null,
      defaultInvoiceCashRegister:  r.invoiceCashRegisterId ? { id: r.invoiceCashRegisterId, name: r.invoiceCashRegisterName } : null,
    } as AppSettings;
  }

  async upsert(data: UpdateAppSettingsInput, companyId = '00000000-0000-0000-0000-000000000001'): Promise<AppSettings> {
    // Use $executeRaw to bypass stale Prisma client runtime validation on FK scalar fields
    const current = await this.get(companyId);

    const budgetCashRegisterId  = data.defaultBudgetCashRegisterId  !== undefined
      ? data.defaultBudgetCashRegisterId
      : (current?.defaultBudgetCashRegister?.id ?? null);
    const invoiceCashRegisterId = data.defaultInvoiceCashRegisterId !== undefined
      ? data.defaultInvoiceCashRegisterId
      : (current?.defaultInvoiceCashRegister?.id ?? null);

    const deadStockDays       = data.deadStockDays       ?? current?.deadStockDays       ?? 90;
    const safetyStockDays     = data.safetyStockDays     ?? current?.safetyStockDays     ?? 14;
    const companyTaxCondition = data.companyTaxCondition ?? current?.companyTaxCondition ?? 'RESPONSABLE_INSCRIPTO';
    const printFormat            = data.printFormat            ?? current?.printFormat            ?? 'A4';
    const printFormatInvoice     = data.printFormatInvoice     ?? current?.printFormatInvoice     ?? 'A4';
    const printFormatBudget      = data.printFormatBudget      ?? current?.printFormatBudget      ?? 'A4';
    const printFormatOrdenPedido = data.printFormatOrdenPedido ?? current?.printFormatOrdenPedido ?? 'THERMAL_80MM';
    const printFormatRemito      = data.printFormatRemito      ?? current?.printFormatRemito      ?? 'A4';
    const printFormatRecibo      = data.printFormatRecibo      ?? current?.printFormatRecibo      ?? 'A4';
    const smtpHost            = data.smtpHost   !== undefined ? data.smtpHost   : (current?.smtpHost   ?? null);
    const smtpPort            = data.smtpPort   ?? current?.smtpPort   ?? 587;
    const smtpUser            = data.smtpUser   !== undefined ? data.smtpUser   : (current?.smtpUser   ?? null);
    const smtpPass            = data.smtpPass   !== undefined ? data.smtpPass   : (current?.smtpPass   ?? null);
    const smtpFrom            = data.smtpFrom   !== undefined ? data.smtpFrom   : (current?.smtpFrom   ?? null);
    const smtpSecure          = data.smtpSecure ?? current?.smtpSecure ?? false;
    const mpAccessToken       = data.mpAccessToken   !== undefined ? data.mpAccessToken   : (current?.mpAccessToken   ?? null);
    const mpPublicKey         = data.mpPublicKey     !== undefined ? data.mpPublicKey     : (current?.mpPublicKey     ?? null);
    const mpWebhookSecret     = data.mpWebhookSecret !== undefined ? data.mpWebhookSecret : (current?.mpWebhookSecret ?? null);
    const mpMode              = data.mpMode ?? current?.mpMode ?? 'test';
    const mpPosId             = data.mpPosId !== undefined ? data.mpPosId : (current?.mpPosId ?? null);

    await prisma.$executeRaw`
      INSERT INTO "app_settings" (
        "id", "deadStockDays", "safetyStockDays",
        "companyTaxCondition", "printFormat",
        "printFormatInvoice", "printFormatBudget", "printFormatOrdenPedido",
        "printFormatRemito", "printFormatRecibo",
        "smtpHost", "smtpPort", "smtpUser", "smtpPass", "smtpFrom", "smtpSecure",
        "mpAccessToken", "mpPublicKey", "mpWebhookSecret", "mpMode", "mpPosId",
        "defaultBudgetCashRegisterId", "defaultInvoiceCashRegisterId", "updatedAt"
      ) VALUES (
        ${companyId},
        ${deadStockDays}, ${safetyStockDays},
        ${companyTaxCondition}, ${printFormat},
        ${printFormatInvoice}, ${printFormatBudget}, ${printFormatOrdenPedido},
        ${printFormatRemito}, ${printFormatRecibo},
        ${smtpHost}, ${smtpPort}, ${smtpUser}, ${smtpPass}, ${smtpFrom}, ${smtpSecure},
        ${mpAccessToken}, ${mpPublicKey}, ${mpWebhookSecret}, ${mpMode}, ${mpPosId},
        ${budgetCashRegisterId}, ${invoiceCashRegisterId}, NOW()
      )
      ON CONFLICT ("id") DO UPDATE SET
        "deadStockDays"                = EXCLUDED."deadStockDays",
        "safetyStockDays"              = EXCLUDED."safetyStockDays",
        "companyTaxCondition"          = EXCLUDED."companyTaxCondition",
        "printFormat"                  = EXCLUDED."printFormat",
        "printFormatInvoice"           = EXCLUDED."printFormatInvoice",
        "printFormatBudget"            = EXCLUDED."printFormatBudget",
        "printFormatOrdenPedido"       = EXCLUDED."printFormatOrdenPedido",
        "printFormatRemito"            = EXCLUDED."printFormatRemito",
        "printFormatRecibo"            = EXCLUDED."printFormatRecibo",
        "smtpHost"                     = EXCLUDED."smtpHost",
        "smtpPort"                     = EXCLUDED."smtpPort",
        "smtpUser"                     = EXCLUDED."smtpUser",
        "smtpPass"                     = EXCLUDED."smtpPass",
        "smtpFrom"                     = EXCLUDED."smtpFrom",
        "smtpSecure"                   = EXCLUDED."smtpSecure",
        "mpAccessToken"                = EXCLUDED."mpAccessToken",
        "mpPublicKey"                  = EXCLUDED."mpPublicKey",
        "mpWebhookSecret"              = EXCLUDED."mpWebhookSecret",
        "mpMode"                       = EXCLUDED."mpMode",
        "mpPosId"                      = EXCLUDED."mpPosId",
        "defaultBudgetCashRegisterId"  = EXCLUDED."defaultBudgetCashRegisterId",
        "defaultInvoiceCashRegisterId" = EXCLUDED."defaultInvoiceCashRegisterId",
        "updatedAt"                    = NOW()
    `;

    if (await registerPaymentColumnsExist()) {
      const registerPaymentInvoice =
        data.defaultRegisterPaymentInvoice ?? current?.defaultRegisterPaymentInvoice ?? false;
      const registerPaymentOrdenPedido =
        data.defaultRegisterPaymentOrdenPedido ?? current?.defaultRegisterPaymentOrdenPedido ?? false;
      await prisma.$executeRaw`
        UPDATE "app_settings" SET
          "defaultRegisterPaymentInvoice"     = ${registerPaymentInvoice},
          "defaultRegisterPaymentOrdenPedido" = ${registerPaymentOrdenPedido}
        WHERE id = ${companyId}
      `;
    }

    if (await timeSurchargeColumnsExist()) {
      const surchargeEnabled = data.timeSurchargeEnabled ?? current?.timeSurchargeEnabled ?? false;
      const surchargeFrom    = data.timeSurchargeFrom    ?? current?.timeSurchargeFrom    ?? '20:00';
      const surchargeTo      = data.timeSurchargeTo      ?? current?.timeSurchargeTo      ?? '23:59';
      const surchargePct     = data.timeSurchargePct     ?? current?.timeSurchargePct     ?? 0;
      await prisma.$executeRaw`
        UPDATE "app_settings" SET
          "timeSurchargeEnabled" = ${surchargeEnabled},
          "timeSurchargeFrom"    = ${surchargeFrom},
          "timeSurchargeTo"      = ${surchargeTo},
          "timeSurchargePct"     = ${surchargePct}
        WHERE id = ${companyId}
      `;
    }

    if (data.defaultInvoiceType !== undefined && await defaultInvoiceTypeColumnExists()) {
      await prisma.$executeRaw`
        UPDATE "app_settings" SET "defaultInvoiceType" = ${data.defaultInvoiceType}
        WHERE id = ${companyId}
      `;
    }

    // Datos de impresión (migración 20261006120000).
    if (await columnExists('app_settings', 'printWebsite')) {
      const pick = (v: string | null | undefined, cur: string | null | undefined) =>
        v !== undefined ? (v || null) : (cur ?? null);
      await prisma.$executeRaw`
        UPDATE "app_settings" SET
          "printWebsite"       = ${pick(data.printWebsite, current?.printWebsite)},
          "printEstablishment" = ${pick(data.printEstablishment, current?.printEstablishment)},
          "remitoCai"          = ${pick(data.remitoCai, current?.remitoCai)},
          "remitoCaiExpiry"    = ${pick(data.remitoCaiExpiry, current?.remitoCaiExpiry)}
        WHERE id = ${companyId}
      `;
    }

    if (data.printFormatCashMovement !== undefined && await columnExists('app_settings', 'printFormatCashMovement')) {
      await prisma.$executeRaw`
        UPDATE "app_settings" SET "printFormatCashMovement" = ${data.printFormatCashMovement}
        WHERE id = ${companyId}
      `;
    }

    if (data.remitoCopies !== undefined && await columnExists('app_settings', 'remitoCopies')) {
      await prisma.$executeRaw`
        UPDATE "app_settings" SET "remitoCopies" = ${data.remitoCopies}
        WHERE id = ${companyId}
      `;
    }

    if (data.uppercaseTexts !== undefined && await columnExists('app_settings', 'uppercaseTexts')) {
      await prisma.$executeRaw`
        UPDATE "app_settings" SET "uppercaseTexts" = ${data.uppercaseTexts}
        WHERE id = ${companyId}
      `;
    }

    return (await this.get(companyId))!;
  }
}
