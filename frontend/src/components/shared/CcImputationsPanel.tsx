import { useState } from 'react';
import { Trash2, ArrowRightLeft, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { Modal, Button } from '../ui';
import { formatCurrency, formatDate } from '../../utils/formatters';

/** Una línea de la imputación: un comprobante y cuánto se le aplicó. */
export interface ImputationLine {
  label: string;
  amount: number;
  currency: string;
}

/** Imputación ya registrada, normalizada para clientes y proveedores. */
export interface ImputationRow {
  id: string;
  date: string;
  number?: string | null;
  userName?: string | null;
  notes?: string | null;
  /** Lo que se canceló (facturas / ND). */
  debits: ImputationLine[];
  /** Con qué se canceló (NC / pagos a cuenta / notas internas). */
  credits: ImputationLine[];
  /** Ajustes que también se borran (diferencia manual, descuento, recargo). */
  extras: ImputationLine[];
}

interface Props {
  rows: ImputationRow[];
  isLoading?: boolean;
  canDelete: boolean;
  onDelete: (id: string) => Promise<void>;
  /** Texto de ayuda bajo el título. */
  hint?: string;
}

const money = (l: ImputationLine) => formatCurrency(l.amount, l.currency as any);

/**
 * Historial de imputaciones de cuenta corriente con la opción (ADMIN) de
 * eliminarlas: el registro se borra y los comprobantes vuelven a quedar como
 * estaban antes de imputar.
 */
export default function CcImputationsPanel({ rows, isLoading, canDelete, onDelete, hint }: Props) {
  const [open, setOpen] = useState(true);
  const [target, setTarget] = useState<ImputationRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    if (!target) return;
    setDeleting(true);
    try {
      await onDelete(target.id);
      setTarget(null);
    } catch {
      // El padre ya mostró el error; el modal queda abierto.
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 text-left"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <ArrowRightLeft className="w-4 h-4 text-primary-500" />
            Imputaciones realizadas
            <span className="text-xs font-normal text-slate-400 dark:text-slate-500">· {rows.length}</span>
          </h3>
          {hint && open && <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{hint}</p>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>

      {open && (
        <div className="divide-y divide-slate-100 dark:divide-slate-700 max-h-[28rem] overflow-y-auto">
          {isLoading ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">Cargando…</p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">Sin imputaciones</p>
          ) : rows.map((r) => (
            <div key={r.id} className="px-4 py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[8rem_1fr_1fr] gap-x-4 gap-y-1 text-sm">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <p className="font-medium text-slate-700 dark:text-slate-300">{formatDate(r.date)}</p>
                  {r.number && <p>{r.number}</p>}
                  {r.userName && <p className="truncate">{r.userName}</p>}
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Canceló</p>
                  {r.debits.map((l, i) => (
                    <p key={i} className="text-slate-800 dark:text-slate-200">
                      {l.label} <span className="tabular-nums text-slate-500 dark:text-slate-400">{money(l)}</span>
                    </p>
                  ))}
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Con</p>
                  {r.credits.map((l, i) => (
                    <p key={i} className="text-slate-800 dark:text-slate-200">
                      {l.label} <span className="tabular-nums text-slate-500 dark:text-slate-400">{money(l)}</span>
                    </p>
                  ))}
                  {r.extras.map((l, i) => (
                    <p key={`x${i}`} className="text-xs text-amber-700 dark:text-amber-400">
                      {l.label} <span className="tabular-nums">{money(l)}</span>
                    </p>
                  ))}
                  {r.notes && <p className="text-xs text-slate-400 dark:text-slate-500 truncate">{r.notes}</p>}
                </div>
              </div>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setTarget(r)}
                  className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                  title="Eliminar imputación"
                  aria-label="Eliminar imputación"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={!!target} onClose={() => !deleting && setTarget(null)} title="Eliminar imputación" size="md">
        {target && (
          <div className="space-y-4">
            <div className="flex gap-3 rounded-lg bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-800 dark:text-red-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <p>La imputación se borra definitivamente y los comprobantes vuelven a quedar como antes de imputar. No se puede deshacer.</p>
            </div>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              {target.debits.map((l, i) => (
                <li key={`d${i}`}>• <b>{l.label}</b> vuelve a quedar pendiente por <span className="tabular-nums">{money(l)}</span></li>
              ))}
              {target.credits.map((l, i) => (
                <li key={`c${i}`}>• <b>{l.label}</b> recupera <span className="tabular-nums">{money(l)}</span> disponibles</li>
              ))}
              {target.extras.map((l, i) => (
                <li key={`x${i}`}>• Se borra: {l.label} <span className="tabular-nums">{money(l)}</span></li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => setTarget(null)} disabled={deleting}>Cancelar</Button>
              <Button variant="danger" type="button" onClick={confirm} isLoading={deleting}>Eliminar imputación</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
