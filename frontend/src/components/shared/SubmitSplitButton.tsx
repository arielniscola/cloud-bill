import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../ui';

export interface SubmitSplitOption<T extends string> {
  value: T;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Si viene, la opción se muestra deshabilitada con este motivo. */
  disabledReason?: string;
}

export interface SubmitSplitButtonProps<T extends string> {
  action: T;
  options: Array<SubmitSplitOption<T>>;
  isLoading: boolean;
  disabled?: boolean;
  onSelect: (action: T) => void;
  onSubmit: (action: T) => void;
}

/**
 * Botón partido de confirmación: la acción principal es la última que usó el
 * usuario y el resto queda en el desplegable. Evita el rodeo de crear el
 * borrador y tener que confirmarlo/emitirlo desde la pantalla de detalle.
 * Lo usan la factura y la orden de pedido.
 */
export default function SubmitSplitButton<T extends string>({
  action, options, isLoading, disabled, onSelect, onSubmit,
}: SubmitSplitButtonProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Escape cierra el menú y no debe llegar al atajo global de "cancelar",
    // que abriría la confirmación de salida.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === action) ?? options[0];

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex">
        <Button
          type="button"
          isLoading={isLoading}
          disabled={disabled}
          onClick={() => onSubmit(current.value)}
          className="flex-1 justify-center rounded-r-none"
        >
          {current.label}
          <kbd className="ml-1.5 text-[11px] font-mono font-normal opacity-60 px-1 py-0.5 rounded bg-white/20 border border-white/30 leading-none">Ctrl+↵</kbd>
        </Button>
        <Button
          type="button"
          disabled={disabled || isLoading}
          aria-label="Más opciones de guardado"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((v) => !v)}
          className="rounded-l-none border-l border-white/25 px-2.5"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </Button>
      </div>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 mb-2 w-full min-w-[260px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden z-20"
        >
          {options.map((option) => {
            const Icon = option.icon;
            const isDisabled = !!option.disabledReason;
            return (
              <button
                key={option.value}
                type="button"
                role="menuitem"
                disabled={isDisabled}
                title={option.disabledReason}
                onClick={() => {
                  setOpen(false);
                  onSelect(option.value);
                  onSubmit(option.value);
                }}
                className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                  isDisabled
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-primary-50 dark:hover:bg-slate-700/60'
                } ${option.value === action ? 'bg-primary-50/60 dark:bg-slate-700/40' : ''}`}
              >
                <Icon className="w-4 h-4 mt-0.5 text-primary-500 dark:text-primary-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">{option.label}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    {option.disabledReason ?? option.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
