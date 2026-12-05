import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Banknote, XCircle, Info, RefreshCw,
  ArrowLeftRight, CreditCard, FileText, Smartphone, CheckCircle2, Wallet,
} from 'lucide-react';
import { Modal, Button, Input, Select, Textarea } from '../ui';
import BancoSelect from './BancoSelect';
import { useBancos, findBancoByName } from './bancosCatalog';
import ChequeNumberInput from './ChequeNumberInput';
import { cashRegistersService, appSettingsService, cardsService, currentAccountsService } from '../../services';
import bankService from '../../services/bank.service';
import { formatCurrency } from '../../utils/formatters';
import { useExchangeRate } from '../../hooks/useExchangeRate';
import { toArs, isForeign } from '../../utils/currencyConversion';
import type { CreateReciboDTO, CashRegister, CustomerCredit } from '../../types';
import type { BankAccount } from '../../types/bank.types';
import type { Card } from '../../types/card.types';

const paymentSchema = z.object({
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  exchangeRate: z.coerce.number().positive('La cotización debe ser mayor a 0').default(1),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'MERCADO_PAGO', 'CHECK', 'CARD', 'COMPENSACION']),
  cashRegisterId: z.string().optional().nullable(),
  bankAccountId: z.string().optional().nullable(),
  reference: z.string().optional().nullable(),
  bank: z.string().optional().nullable(),
  checkDueDate: z.string().optional().nullable(),
  installments: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().optional().nullable(),
  cardId: z.string().optional().nullable(),
  surchargePercent: z.coerce.number().min(0).optional().nullable(),
  surchargeAmount: z.coerce.number().min(0).optional().nullable(),
  discountAmount: z.coerce.number().min(0, 'No puede ser negativo').optional().nullable(),
  interestAmount: z.coerce.number().min(0, 'No puede ser negativo').optional().nullable(),
  /** Saldo a favor elegido: `INVOICE:<id>` o `MOVEMENT:<id>`. */
  creditKey: z.string().optional().nullable(),
});

type PaymentFormData = z.infer<typeof paymentSchema>;

const METHODS: Array<{
  value: PaymentFormData['paymentMethod'];
  label: string;
  icon: React.ReactNode;
}> = [
  { value: 'CASH',          label: 'Efectivo',       icon: <Banknote className="w-4 h-4" /> },
  { value: 'BANK_TRANSFER', label: 'Transferencia',  icon: <ArrowLeftRight className="w-4 h-4" /> },
  { value: 'CARD',          label: 'Tarjeta',        icon: <CreditCard className="w-4 h-4" /> },
  { value: 'MERCADO_PAGO',  label: 'Mercado Pago',   icon: <Smartphone className="w-4 h-4" /> },
  { value: 'CHECK',         label: 'Cheque',         icon: <FileText className="w-4 h-4" /> },
];

const CREDIT_METHOD = { value: 'COMPENSACION' as const, label: 'Saldo a favor', icon: <Wallet className="w-4 h-4" /> };
const creditKeyOf = (c: CustomerCredit) =>
  c.creditInvoiceId ? `INVOICE:${c.creditInvoiceId}` : `MOVEMENT:${c.creditMovementId}`;

// Methods that need a cash register destination — MP va a su propia cuenta,
// no a caja física.
const CAJA_METHODS = ['CASH', 'CARD'];

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: CreateReciboDTO) => Promise<void>;
  remaining: number;
  currency: string;
  isLoading?: boolean;
  defaultCashRegisterId?: string | null;
  title?: string;
  /** 'payment' = cobro (default) · 'refund' = devolución (Nota de Crédito) */
  mode?: 'payment' | 'refund';
  /** Total del documento — con `paidCount` muestra el desglose "total / cobrado / pendiente" */
  total?: number;
  /** Cantidad de recibos ya emitidos contra el documento */
  paidCount?: number;
  /** Medio con el que abre el modal (por defecto efectivo). */
  defaultPaymentMethod?: PaymentFormData['paymentMethod'];
  /** Cliente del comprobante: habilita "Saldo a favor" (NC, NC internas, pagos a cuenta). */
  customerId?: string | null;
  /** Habilita descuento cedido / recargo en el cobro (solo cobro de facturas). */
  allowAdjustments?: boolean;
}

export function PaymentModal({
  open,
  onClose,
  onSubmit,
  remaining,
  currency,
  isLoading,
  defaultCashRegisterId,
  title,
  mode = 'payment',
  total,
  paidCount,
  defaultPaymentMethod = 'CASH',
  customerId,
  allowAdjustments = false,
}: PaymentModalProps) {
  const isRefund = mode === 'refund';
  const L = {
    title:    title ?? (isRefund ? 'Registrar devolución' : 'Registrar pago'),
    amount:   isRefund ? 'Monto a devolver' : 'Monto a cobrar',
    total:    isRefund ? 'Devolver total' : 'Cobrar total',
    submit:   isRefund ? 'Confirmar devolución' : 'Confirmar pago',
  };
  const isUSD = currency === 'USD';
  // El saldo se muestra en pesos con la cotización del día; el importe en la
  // moneda del comprobante queda como referencia. El campo "Monto" sigue
  // cargándose en la moneda del comprobante, que es como se guarda el recibo.
  const er = useExchangeRate();
  const foreignDoc = isForeign(currency);
  const money = (n: number) => {
    const ars = toArs(n, currency, er.rate);
    return formatCurrency(ars ?? n, ars === null ? currency : 'ARS');
  };
  const ref = (n: number) =>
    foreignDoc && er.rate !== null
      ? <span className="ml-1 text-[11px] font-normal text-slate-400 dark:text-slate-500">{formatCurrency(n, currency)}</span>
      : null;
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loadingCR, setLoadingCR] = useState(false);
  const [loadingRate, setLoadingRate] = useState(false);
  const [credits, setCredits] = useState<CustomerCredit[]>([]);
  const [showAdjustments, setShowAdjustments] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema) as any,
    defaultValues: {
      amount: remaining,
      exchangeRate: 1,
      paymentMethod: 'CASH',
      cashRegisterId: null,
      bankAccountId: null,
      cardId: null,
      surchargePercent: null,
      surchargeAmount: null,
    },
  });

  const bancos = useBancos();
  const paymentMethod = watch('paymentMethod');
  const amount = watch('amount') || 0;
  const exchangeRate = watch('exchangeRate') || 1;
  const arsEquivalent = isUSD ? amount * exchangeRate : 0;
  const discountAmount = Number(watch('discountAmount') || 0);
  const interestAmount = Number(watch('interestAmount') || 0);
  // Lo que el cobro aplica a la factura: plata + descuento cedido − recargo.
  const applied = Math.round((Number(amount) + discountAmount - interestAmount) * 100) / 100;
  const afterPayment = Math.max(0, Math.round((remaining - applied) * 100) / 100);
  const isFullPayment = applied > 0 && afterPayment === 0;
  const isCompensation = watch('paymentMethod') === 'COMPENSACION';
  const selectedCredit = credits.find((c) => creditKeyOf(c) === watch('creditKey')) ?? null;
  const fullAmount = Math.max(0, Math.round((remaining - discountAmount + interestAmount) * 100) / 100);
  const suggestedAmount = isCompensation && selectedCredit ? Math.min(fullAmount, selectedCredit.balance) : fullAmount;

  const selectedCardId = watch('cardId');
  const selectedCard = cards.find((c) => c.id === selectedCardId) ?? null;
  const selectedInstallments = watch('installments') || 1;
  const surchargePercent = watch('surchargePercent') || 0;
  const chequeBanco = findBancoByName(bancos, watch('bank'));
  const surchargeAmount = amount > 0 && surchargePercent > 0
    ? Math.round(amount * surchargePercent / 100 * 100) / 100
    : 0;
  const totalToCharge = amount + surchargeAmount;

  const needsCaja = CAJA_METHODS.includes(paymentMethod);
  const needsBanco = paymentMethod === 'BANK_TRANSFER';

  // La cotización sale del servicio compartido (mismo valor que usan la cuenta
  // corriente y los listados), no de un fetch propio del modal.
  const fetchBNARate = async () => {
    setLoadingRate(true);
    try {
      await er.refresh();
    } finally {
      setLoadingRate(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    reset({
      amount: remaining,
      exchangeRate: 1,
      paymentMethod: defaultPaymentMethod,
      cashRegisterId: null,
      bankAccountId: null,
      reference: null,
      bank: null,
      checkDueDate: null,
      installments: null,
      notes: null,
      cardId: null,
      surchargePercent: null,
      surchargeAmount: null,
      discountAmount: null,
      interestAmount: null,
      creditKey: null,
    });
    setShowAdjustments(false);
    setCredits([]);
    if (customerId && !isRefund) {
      currentAccountsService.getCredits(customerId, currency)
        .then((list) => setCredits(list))
        .catch(() => setCredits([]));
    }
    setLoadingCR(true);
    Promise.all([
      cashRegistersService.getAll(true),
      appSettingsService.get().catch(() => null),
      bankService.getAll().catch(() => []),
      cardsService.getAll().catch(() => []),
    ])
      .then(([crs, settings, banks, cardList]) => {
        setCashRegisters(crs);
        setBankAccounts((banks as BankAccount[]).filter((b) => b.isActive));
        setCards((cardList as Card[]).filter((c) => c.isActive));
        const preferred = defaultCashRegisterId
          || settings?.defaultInvoiceCashRegisterId
          || settings?.defaultBudgetCashRegisterId;
        const found = preferred ? crs.find((c: CashRegister) => c.id === preferred) : null;
        setValue('cashRegisterId', found ? found.id : crs[0]?.id ?? null);
        const firstBank = (banks as BankAccount[]).find((b) => b.isActive);
        setValue('bankAccountId', firstBank?.id ?? null);
        // Abierto directo en "Tarjeta": el efecto de cambio de medio corrió
        // antes de que llegaran las tarjetas, así que la primera se elige acá.
        const firstCard = (cardList as Card[]).find((c) => c.isActive);
        if (defaultPaymentMethod === 'CARD' && firstCard) {
          setValue('cardId', firstCard.id);
          setValue('installments', 1);
          setValue('surchargePercent', firstCard.surcharges.find((s) => s.installments === 1)?.surchargePercent ?? 0);
        }
      })
      .finally(() => setLoadingCR(false));
    if (isUSD) fetchBNARate();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // La cotización del formulario sigue a la del servicio compartido: así el
  // recibo se registra con el mismo valor con el que se mostró el saldo.
  useEffect(() => {
    if (open && isUSD && er.rate) setValue('exchangeRate', er.rate);
  }, [open, isUSD, er.rate, setValue]);

  // When switching method, pre-select the first available destination
  useEffect(() => {
    if (needsBanco && bankAccounts.length > 0 && !watch('bankAccountId')) {
      setValue('bankAccountId', bankAccounts[0].id);
    }
    if (needsCaja && cashRegisters.length > 0 && !watch('cashRegisterId')) {
      setValue('cashRegisterId', cashRegisters[0].id);
    }
    if (paymentMethod === 'COMPENSACION') {
      const first = credits[0];
      if (first && !watch('creditKey')) {
        setValue('creditKey', creditKeyOf(first));
        setValue('amount', Math.min(Number(watch('amount') || 0) || remaining, first.balance));
      }
    }
    if (paymentMethod !== 'CARD') {
      setValue('cardId', null);
      setValue('surchargePercent', null);
      setValue('surchargeAmount', null);
    } else if (cards.length > 0 && !watch('cardId')) {
      const firstCard = cards[0];
      setValue('cardId', firstCard.id);
      const contado = firstCard.surcharges.find((s) => s.installments === 1);
      setValue('installments', 1);
      setValue('surchargePercent', contado?.surchargePercent ?? 0);
    }
  }, [paymentMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  // When card or installments change, recalculate surcharge
  useEffect(() => {
    if (paymentMethod !== 'CARD' || !selectedCard) return;
    const surcharge = selectedCard.surcharges.find((s) => s.installments === selectedInstallments);
    setValue('surchargePercent', surcharge?.surchargePercent ?? 0);
    setValue('surchargeAmount', surchargeAmount);
  }, [selectedCardId, selectedInstallments]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep surchargeAmount in sync with amount changes
  useEffect(() => {
    if (paymentMethod === 'CARD' && surchargePercent > 0) {
      setValue('surchargeAmount', surchargeAmount);
    }
  }, [amount, surchargePercent]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFormSubmit = async (data: PaymentFormData) => {
    const isCard = data.paymentMethod === 'CARD';
    const credit = data.paymentMethod === 'COMPENSACION' ? selectedCredit : null;
    await onSubmit({
      amount: data.amount,
      exchangeRate: isUSD ? data.exchangeRate : undefined,
      paymentMethod: data.paymentMethod,
      cashRegisterId: needsCaja ? (data.cashRegisterId || null) : null,
      bankAccountId: needsBanco ? (data.bankAccountId || null) : null,
      reference: data.reference || null,
      bank: data.bank || null,
      checkDueDate: data.checkDueDate || null,
      installments: data.installments || null,
      notes: data.notes || null,
      cardId: isCard ? (data.cardId || null) : null,
      surchargePercent: isCard ? (data.surchargePercent || null) : null,
      surchargeAmount: isCard ? (surchargeAmount || null) : null,
      discountAmount: allowAdjustments ? (Number(data.discountAmount) || 0) : 0,
      interestAmount: allowAdjustments ? (Number(data.interestAmount) || 0) : 0,
      creditInvoiceId: credit?.creditInvoiceId ?? null,
      creditMovementId: credit?.creditMovementId ?? null,
    } as any);
  };

  // Determine if submit should be disabled
  const submitDisabled =
    (needsCaja && cashRegisters.length === 0) ||
    (needsBanco && bankAccounts.length === 0) ||
    (isCompensation && (!selectedCredit || amount > selectedCredit.balance + 0.005)) ||
    applied <= 0 || applied > remaining + 0.005;
  const methods = credits.length > 0 ? [...METHODS, CREDIT_METHOD] : METHODS;

  return (
    <Modal isOpen={open} onClose={onClose} title={L.title} size="md">
      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-5">

        {/* ── Balance summary card ── */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 overflow-hidden">
          {/* Desglose total / cobrado / pendiente — evita el error más común
              del cobro parcial: cargar el total cuando ya había recibos */}
          {total !== undefined && total > remaining && (
            <div className="grid grid-cols-2 gap-y-1 px-4 py-2.5 border-b border-slate-200 dark:border-slate-600 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Total del comprobante</span>
              <span className="text-right font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                {money(total)}{ref(total)}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {isRefund ? 'Devuelto' : 'Cobrado'}{paidCount ? ` en ${paidCount} recibo${paidCount !== 1 ? 's' : ''}` : ''}
              </span>
              <span className="text-right font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                − {money(total - remaining)}{ref(total - remaining)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-600">
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Saldo pendiente</span>
            <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {money(remaining)}{ref(remaining)}
            </span>
          </div>
          {amount > 0 && (
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isFullPayment ? 'Pago completo' : 'Saldo después del pago'}
              </span>
              {isFullPayment ? (
                <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Cancelado
                </span>
              ) : (
                <span className="text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  {money(afterPayment)}{ref(afterPayment)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── Exchange rate (USD only) ── */}
        {isUSD && (
          <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-primary-800 dark:text-primary-300">
                Cotización Banco Nación (venta)
              </span>
              <button
                type="button"
                onClick={fetchBNARate}
                disabled={loadingRate}
                className="flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-200 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${loadingRate ? 'animate-spin' : ''}`} />
                {loadingRate ? 'Consultando...' : 'Actualizar'}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">$</span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                {...register('exchangeRate')}
                error={errors.exchangeRate?.message}
              />
              <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">ARS/USD</span>
            </div>
            {amount > 0 && exchangeRate > 0 && (
              <div className="flex justify-between items-center pt-1 border-t border-primary-200 dark:border-primary-700">
                <span className="text-xs text-primary-700 dark:text-primary-300">
                  {formatCurrency(amount, 'USD')} × {exchangeRate.toLocaleString('es-AR')}
                </span>
                <span className="text-sm font-bold text-primary-800 dark:text-primary-200 tabular-nums">
                  = {formatCurrency(arsEquivalent, 'ARS')}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── Amount ── */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {isUSD ? `${L.amount} (USD)` : L.amount}
            </label>
            {Number(amount) !== suggestedAmount && suggestedAmount > 0 && (
              <button
                type="button"
                onClick={() => setValue('amount', suggestedAmount)}
                className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-200 font-medium transition-colors"
              >
                {L.total}
              </button>
            )}
          </div>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            {...register('amount')}
            error={errors.amount?.message}
          />
          {applied > remaining + 0.005 && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              Lo aplicado ({money(applied)}) supera el saldo pendiente.
            </p>
          )}
        </div>

        {/* ── Descuento cedido / recargo ── */}
        {allowAdjustments && !isRefund && (
          showAdjustments ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-600 p-3 space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Descuento cedido"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  {...register('discountAmount')}
                  error={errors.discountAmount?.message}
                />
                <Input
                  label="Recargo / interés"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  {...register('interestAmount')}
                  error={errors.interestAmount?.message}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                El descuento cancela deuda sin cobrarla; el recargo se suma a lo que paga el cliente.
                Los dos quedan como movimientos propios en la cuenta corriente.
                {(discountAmount > 0 || interestAmount > 0) && (
                  <> Aplicado a la factura: <strong className="tabular-nums">{money(applied)}</strong>.</>
                )}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAdjustments(true)}
              className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-200"
            >
              + Descuento o recargo
            </button>
          )
        )}

        {/* ── Payment method ── */}
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Método de pago
          </label>
          <div className={`grid gap-2 ${methods.length > 5 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-5'}`}>
            {methods.map((m) => {
              const active = paymentMethod === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setValue('paymentMethod', m.value)}
                  className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl text-xs font-medium border transition-all duration-150 ${
                    active
                      ? 'bg-primary-600 text-white border-primary-600 shadow-sm shadow-primary-200 dark:shadow-primary-900/40'
                      : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:border-primary-300 dark:hover:border-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                  }`}
                >
                  {m.icon}
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Cash register — only for CASH / CARD / MERCADO_PAGO ── */}
        {needsCaja && (
          loadingCR ? (
            <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg animate-pulse" />
          ) : cashRegisters.length === 0 ? (
            <div className="flex items-start gap-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
              <XCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 dark:text-amber-400">
                No hay cajas activas.{' '}
                <a href="/cash-registers" className="underline font-medium">Creá una caja</a>.
              </p>
            </div>
          ) : (
            <Select
              label="Caja destino"
              options={cashRegisters.map((cr) => ({ value: cr.id, label: cr.name }))}
              value={watch('cashRegisterId') ?? ''}
              onChange={(val) => setValue('cashRegisterId', val || null)}
            />
          )
        )}

        {/* ── Bank account — only for BANK_TRANSFER ── */}
        {needsBanco && (
          loadingCR ? (
            <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg animate-pulse" />
          ) : bankAccounts.length === 0 ? (
            <div className="flex items-start gap-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
              <XCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 dark:text-amber-400">
                No hay cuentas bancarias activas.{' '}
                <a href="/banks" className="underline font-medium">Creá una cuenta</a>.
              </p>
            </div>
          ) : (
            <Select
              label="Cuenta bancaria destino"
              options={bankAccounts.map((b) => ({ value: b.id, label: `${b.name} — ${b.bank}` }))}
              value={watch('bankAccountId') ?? ''}
              onChange={(val) => setValue('bankAccountId', val || null)}
            />
          )
        )}

        {/* ── Saldo a favor (compensación) ── */}
        {isCompensation && (
          <div className="space-y-2">
            <Select
              label="Saldo a favor a aplicar"
              options={credits.map((c) => ({
                value: creditKeyOf(c),
                label: `${c.number} — disponible ${formatCurrency(c.balance, c.currency)}`,
              }))}
              value={watch('creditKey') ?? ''}
              onChange={(val) => {
                setValue('creditKey', val || null);
                const c = credits.find((x) => creditKeyOf(x) === val);
                if (c && Number(watch('amount')) > c.balance) setValue('amount', Math.min(c.balance, fullAmount));
              }}
            />
            <div className="flex items-start gap-2.5 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3">
              <Info className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-emerald-800 dark:text-emerald-300">
                Se emite un recibo de <strong>compensación</strong>: aplica el crédito del cliente a esta factura
                sin mover caja ni banco.
                {selectedCredit && amount > selectedCredit.balance + 0.005 && (
                  <> El monto supera lo disponible ({formatCurrency(selectedCredit.balance, selectedCredit.currency)}).</>
                )}
              </p>
            </div>
          </div>
        )}

        {/* ── Mercado Pago notice ── */}
        {paymentMethod === 'MERCADO_PAGO' && (
          <div className="flex items-start gap-2.5 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
            <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-blue-800 dark:text-blue-400">
              Registra un cobro ya recibido en tu cuenta de <strong>Mercado Pago</strong>. No se acredita en caja —
              el movimiento queda visible en la sección Mercado Pago.
            </p>
          </div>
        )}

        {/* ── Conditional fields ── */}
        {(paymentMethod === 'BANK_TRANSFER' || paymentMethod === 'MERCADO_PAGO') && (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="N° de referencia"
              placeholder="Opcional"
              {...register('reference')}
            />
            {paymentMethod === 'BANK_TRANSFER' && (
              <BancoSelect
                label="Banco origen"
                placeholder="Opcional"
                value={watch('bank')}
                onChange={(v) => setValue('bank', v)}
              />
            )}
          </div>
        )}

        {paymentMethod === 'CHECK' && (
          <div className="space-y-3">
            <BancoSelect
              label="Banco emisor"
              value={watch('bank')}
              onChange={(v) => setValue('bank', v)}
            />
            <ChequeNumberInput
              value={watch('reference')}
              onChange={(v) => setValue('reference', v)}
              bancoCode={chequeBanco?.code}
              sucursal={chequeBanco?.sucursal}
              error={errors.reference?.message}
            />
            <Input
              label="Fecha de vencimiento"
              type="date"
              {...register('checkDueDate')}
            />
          </div>
        )}

        {paymentMethod === 'CARD' && (
          <div className="space-y-3">
            {/* Card selector */}
            {loadingCR ? (
              <div className="h-10 bg-slate-100 dark:bg-slate-700 rounded-lg animate-pulse" />
            ) : cards.length === 0 ? (
              <div className="flex items-start gap-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                <XCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-amber-800 dark:text-amber-400">
                  No hay tarjetas activas.{' '}
                  <a href="/cards" className="underline font-medium">Configurá una tarjeta</a>.
                </p>
              </div>
            ) : (
              <Select
                label="Tarjeta"
                options={cards.map((c) => ({ value: c.id, label: `${c.name}${c.bank ? ` — ${c.bank}` : ''}` }))}
                value={watch('cardId') ?? ''}
                onChange={(val) => {
                  setValue('cardId', val || null);
                  setValue('installments', 1);
                }}
              />
            )}

            {/* Installments */}
            {selectedCard && selectedCard.surcharges.length > 0 ? (
              <Select
                label="Cuotas"
                options={selectedCard.surcharges
                  .slice()
                  .sort((a, b) => a.installments - b.installments)
                  .map((s) => ({
                    value: String(s.installments),
                    label: `${s.installments === 1 ? 'Contado' : `${s.installments} cuotas`}${s.surchargePercent > 0 ? ` (+${s.surchargePercent}%)` : ' (sin recargo)'}`,
                  }))}
                value={String(watch('installments') || 1)}
                onChange={(val) => setValue('installments', Number(val))}
              />
            ) : (
              <Input
                label="Cuotas"
                type="number"
                min={1}
                defaultValue={1}
                {...register('installments')}
              />
            )}

            {/* Surcharge summary */}
            {surchargePercent > 0 && amount > 0 && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-amber-700 dark:text-amber-300">Monto base</span>
                  <span className="font-medium text-amber-800 dark:text-amber-200">{formatCurrency(amount, currency)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-amber-700 dark:text-amber-300">Recargo ({surchargePercent}%)</span>
                  <span className="font-medium text-amber-800 dark:text-amber-200">+{formatCurrency(surchargeAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold border-t border-amber-200 dark:border-amber-700 pt-1 mt-1">
                  <span className="text-amber-800 dark:text-amber-200">Total a cobrar</span>
                  <span className="text-amber-900 dark:text-amber-100">{formatCurrency(totalToCharge, currency)}</span>
                </div>
              </div>
            )}

            <Input
              label="Últimos 4 dígitos"
              maxLength={4}
              placeholder="1234"
              {...register('reference')}
            />
          </div>
        )}

        {/* ── Notes ── */}
        <Textarea
          label="Notas (opcional)"
          rows={2}
          {...register('notes')}
        />

        {/* ── Actions ── */}
        <div className="flex gap-3 pt-1 border-t border-slate-100 dark:border-slate-700">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading} className="flex-1 justify-center">
            Cancelar
          </Button>
          <Button type="submit" isLoading={isLoading} disabled={submitDisabled} className="flex-2 justify-center flex-1">
            <Banknote className="w-4 h-4 mr-2" />
            {L.submit}
          </Button>
        </div>

      </form>
    </Modal>
  );
}
