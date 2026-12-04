import { useState } from 'react';
import { Input } from '../ui';

interface Props {
  /** Total actual de la línea (neto del descuento + IVA). */
  value: number;
  /** Recibe el total tipeado; el padre recalcula el precio unitario. */
  onChange: (lineTotal: number) => void;
  label?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Total de la línea, editable. Mientras se escribe muestra lo tipeado; fuera de
 * foco, el que surge de cantidad × unitario − descuento + IVA. Al cambiarlo, el
 * unitario se ajusta para que la línea dé exactamente ese total.
 */
export default function LineTotalInput({ value, onChange, label, className, disabled }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = Math.round((value || 0) * 100) / 100;

  return (
    <Input
      label={label}
      type="number"
      step="any"
      min="0"
      placeholder="0.00"
      title="Total de la línea: el precio unitario se ajusta solo"
      className={['text-right font-semibold tabular-nums', className].filter(Boolean).join(' ')}
      disabled={disabled}
      value={draft ?? (shown ? String(shown) : '')}
      onFocus={() => setDraft(shown ? String(shown) : '')}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const v = Number(raw);
        if (raw !== '' && Number.isFinite(v) && v >= 0) onChange(v);
      }}
    />
  );
}
