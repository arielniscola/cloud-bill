import { useState, useEffect, useRef } from 'react';
import { X, ExternalLink, Copy, CheckCircle, Smartphone, QrCode, RefreshCw, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import QRCode from 'qrcode';
import { Button } from '../ui';
import { formatCurrency } from '../../utils/formatters';
import { mercadoPagoService } from '../../services';
import type { MpPreferenceResult, MpQrResult, CreateMpPreferenceDTO } from '../../types/mercadopago.types';
import { apiErrorMessage } from '../../utils/apiError';

interface Props {
  open: boolean;
  onClose: () => void;
  onPaymentRegistered?: () => void;
  /** Pass one of these to generate the link */
  invoiceId?:     string;
  budgetId?:      string;
  ordenPedidoId?: string;
  cashRegisterId?: string | null;
  /** Label shown in the modal header */
  title?: string;
}

export default function MercadoPagoPayModal({
  open,
  onClose,
  onPaymentRegistered,
  invoiceId,
  budgetId,
  ordenPedidoId,
  cashRegisterId,
  title = 'Cobrar con MercadoPago',
}: Props) {
  const [preference, setPreference] = useState<MpPreferenceResult | null>(null);
  const [isLoading,  setIsLoading]  = useState(false);
  const [tab,        setTab]        = useState<'link' | 'qr'>('link');
  const [copied,     setCopied]     = useState(false);
  const [qr,         setQr]         = useState<MpQrResult | null>(null);
  const [qrLoading,  setQrLoading]  = useState(false);
  const [qrError,    setQrError]    = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Generación lazy por pestaña: el link y el QR se crean recién al ver su
  // pestaña (evita generar ambos comprobantes si sólo se usa uno). Al cerrar se
  // resetea todo para que el próximo open regenere con el saldo actual.
  useEffect(() => {
    if (!open) {
      setPreference(null);
      setQr(null);
      setQrError(null);
      setTab('link');
      return;
    }
    if (tab === 'link' && !preference && !isLoading) generatePreference();
    if (tab === 'qr'   && !qr && !qrLoading && !qrError) generateQr();
  }, [open, tab]);

  // Renderiza el qr_data (string EMV) en el canvas.
  useEffect(() => {
    if (qr && tab === 'qr' && canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, qr.qrData, {
        width: 240,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      }).catch(() => {});
    }
  }, [qr, tab]);

  const generatePreference = async () => {
    setIsLoading(true);
    try {
      const dto: CreateMpPreferenceDTO = { cashRegisterId };
      if (invoiceId)     dto.invoiceId     = invoiceId;
      if (budgetId)      dto.budgetId      = budgetId;
      if (ordenPedidoId) dto.ordenPedidoId = ordenPedidoId;
      const result = await mercadoPagoService.createPreference(dto);
      setPreference(result);
    } catch (err) {
      toast.error(apiErrorMessage(err) ?? 'Error al generar el link de pago');
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  const generateQr = async () => {
    setQrLoading(true);
    setQrError(null);
    try {
      const dto: CreateMpPreferenceDTO = { cashRegisterId };
      if (invoiceId)     dto.invoiceId     = invoiceId;
      if (budgetId)      dto.budgetId      = budgetId;
      if (ordenPedidoId) dto.ordenPedidoId = ordenPedidoId;
      const result = await mercadoPagoService.createQrOrder(dto);
      setQr(result);
    } catch (err) {
      setQrError(apiErrorMessage(err) ?? 'Error al generar el QR presencial');
    } finally {
      setQrLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!preference) return;
    await navigator.clipboard.writeText(preference.payUrl);
    setCopied(true);
    toast.success('Link copiado');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenLink = () => {
    if (preference) window.open(preference.payUrl, '_blank', 'noopener,noreferrer');
  };

  const handleRefresh = () => {
    if (tab === 'qr') {
      setQr(null);
      setQrError(null);
      generateQr();
    } else {
      setPreference(null);
      generatePreference();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-slate-100 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center">
              <Smartphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
              {preference && (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {preference.mode === 'test' ? 'Modo Sandbox' : 'Modo Producción'} •{' '}
                  {formatCurrency(preference.amount, 'ARS')}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <div className="w-10 h-10 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Generando link de pago...</p>
            </div>
          ) : preference ? (
            <>
              {/* Tabs */}
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-700 rounded-lg p-1 mb-5">
                <button
                  onClick={() => setTab('link')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    tab === 'link'
                      ? 'bg-white dark:bg-slate-600 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Link de pago
                </button>
                <button
                  onClick={() => setTab('qr')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    tab === 'qr'
                      ? 'bg-white dark:bg-slate-600 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Código QR
                </button>
              </div>

              {tab === 'link' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-700 rounded-xl p-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Link de pago</p>
                    <p className="text-xs font-mono text-slate-800 dark:text-slate-200 break-all leading-relaxed">
                      {preference.payUrl}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={handleCopy} className="flex-1">
                      {copied ? (
                        <><CheckCircle className="w-3.5 h-3.5 mr-1.5 text-emerald-500" />Copiado</>
                      ) : (
                        <><Copy className="w-3.5 h-3.5 mr-1.5" />Copiar link</>
                      )}
                    </Button>
                    <Button size="sm" onClick={handleOpenLink} className="flex-1">
                      <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                      Abrir en MP
                    </Button>
                  </div>

                  <div className="bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/40 rounded-lg p-3 text-xs text-sky-700 dark:text-sky-400">
                    <p className="font-medium mb-0.5">¿Cómo cobrar?</p>
                    <p>Compartí el link con tu cliente por WhatsApp, email o mostralo en pantalla. Cuando el cliente pague, el sistema registrará el recibo automáticamente.</p>
                  </div>
                </div>
              )}

              {tab === 'qr' && (
                <div className="space-y-4">
                  {qrLoading ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-3">
                      <div className="w-10 h-10 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-sm text-slate-500 dark:text-slate-400">Generando QR presencial...</p>
                    </div>
                  ) : qrError ? (
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 rounded-lg p-4 text-xs text-amber-700 dark:text-amber-400 flex gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium mb-0.5">No se pudo generar el QR</p>
                        <p>{qrError}</p>
                      </div>
                    </div>
                  ) : qr ? (
                    <>
                      <div className="flex justify-center">
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                          <canvas ref={canvasRef} className="block" />
                        </div>
                      </div>

                      <div className="bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/40 rounded-lg p-3 text-xs text-sky-700 dark:text-sky-400">
                        <p className="font-medium mb-0.5">Pago presencial (posnet)</p>
                        <p>Mostrá este QR al cliente para que lo escanee con la app de MercadoPago. El pago aparece dentro de la app y se registra automáticamente al confirmar.</p>
                      </div>
                    </>
                  ) : null}
                </div>
              )}

              {preference.mode === 'test' && (
                <div className="mt-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 rounded-lg p-2.5 text-xs text-amber-700 dark:text-amber-400">
                  Modo sandbox — los pagos son de prueba y no se cobran realmente.
                </div>
              )}

              <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  onClick={handleRefresh}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tab === 'qr' ? 'Regenerar QR' : 'Regenerar link'}
                </button>
                {onPaymentRegistered && (
                  <Button variant="outline" size="sm" onClick={() => { onPaymentRegistered(); onClose(); }}>
                    <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                    Marcar como pagado
                  </Button>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
