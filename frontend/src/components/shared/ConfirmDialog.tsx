import { AlertTriangle } from 'lucide-react';
import { Modal, Button } from '../ui';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  onCancel?: () => void;
  onConfirm: () => void;
  title?: string;
  message: string;
  /** Aviso destacado (no bloquea la confirmación). */
  warning?: string | null;
  confirmText?: string;
  confirmLabel?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  isLoading?: boolean;
}

export default function ConfirmDialog({
  isOpen,
  onClose,
  onCancel,
  onConfirm,
  title = 'Confirmar acción',
  message,
  warning,
  confirmText,
  confirmLabel,
  cancelText = 'Cancelar',
  variant = 'danger',
  isLoading = false,
}: ConfirmDialogProps) {
  const resolvedConfirmText = confirmLabel ?? confirmText ?? 'Confirmar';
  const resolvedClose = onClose ?? onCancel ?? (() => {});
  const iconColors = {
    danger: 'text-red-600 bg-red-100',
    warning: 'text-yellow-600 bg-yellow-100',
    info: 'text-blue-600 bg-blue-100',
  };

  const buttonVariants = {
    danger: 'danger' as const,
    warning: 'primary' as const,
    info: 'primary' as const,
  };

  return (
    <Modal isOpen={isOpen} onClose={resolvedClose} size="sm">
      <div className="flex flex-col items-center text-center">
        <div
          className={`p-3 rounded-full ${iconColors[variant]} mb-4`}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">{title}</h3>
        <p className={`text-sm text-slate-500 dark:text-slate-400 ${warning ? 'mb-3' : 'mb-6'}`}>{message}</p>
        {warning && (
          <p className="mb-6 w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
            {warning}
          </p>
        )}
        <div className="flex gap-3 w-full">
          <Button
            variant="outline"
            className="flex-1"
            onClick={resolvedClose}
            disabled={isLoading}
          >
            {cancelText}
          </Button>
          <Button
            variant={buttonVariants[variant]}
            className="flex-1"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {resolvedConfirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
