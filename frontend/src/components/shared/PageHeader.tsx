import { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  backTo?: string;
  /** Alternativa a backTo cuando volver depende del origen (p. ej. navigate(-1)). */
  onBack?: () => void;
  actions?: ReactNode;
  /** Margen inferior; pasar '' cuando el contenedor ya separa con space-y. */
  className?: string;
}

export default function PageHeader({
  title,
  subtitle,
  backTo,
  onBack,
  actions,
  className = 'mb-6',
}: PageHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {(backTo || onBack) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => (onBack ? onBack() : navigate(backTo!))}
              aria-label="Volver"
              className="p-1.5 text-slate-400 hover:text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{title}</h1>
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
