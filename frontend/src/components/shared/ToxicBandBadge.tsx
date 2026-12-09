import { findToxicBand } from '../../types/agro.types';

/**
 * Banda toxicológica SENASA (módulo agroquímicos). Sin banda no dibuja nada,
 * así que se puede poner en cualquier listado sin preguntar por el módulo.
 */
export default function ToxicBandBadge({
  band,
  compact = false,
  className = '',
}: {
  band: string | null | undefined;
  /** Solo la franja de color (para filas densas). */
  compact?: boolean;
  className?: string;
}) {
  const b = findToxicBand(band);
  if (!b) return null;
  const darkText = b.code === 'II'; // amarillo: texto oscuro para contraste
  if (compact) {
    return (
      <span
        title={`${b.label} — ${b.description}`}
        className={`inline-block w-1.5 h-4 rounded-sm align-middle flex-shrink-0 ${className}`}
        style={{ backgroundColor: b.color }}
      />
    );
  }
  return (
    <span
      title={b.description}
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold leading-none whitespace-nowrap ${className}`}
      style={{ backgroundColor: b.color, color: darkText ? '#1e293b' : '#fff' }}
    >
      {b.label}
    </span>
  );
}
