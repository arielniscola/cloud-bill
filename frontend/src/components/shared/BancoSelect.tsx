import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, ChevronDown, Landmark } from 'lucide-react';
import type { Banco } from '../../types';
import { useBancos, findBancoByName } from './bancosCatalog';
import { useListKeyboardNav } from '../../hooks/useListKeyboardNav';

interface Props {
  value: string | null | undefined;
  onChange: (value: string) => void;
  /** Se dispara además de onChange con el banco elegido del catálogo (null al limpiar). */
  onSelectBanco?: (banco: Banco | null) => void;
  label?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  error?: string;
}

/**
 * Selector de banco con buscador sobre el catálogo de bancos ya creados
 * (parametrización). El valor guardado sigue siendo el NOMBRE (string),
 * compatible con los campos existentes (`bank`).
 */
export function BancoSelect({
  value, onChange, onSelectBanco, label,
  placeholder = 'Seleccionar banco…', className, disabled, error,
}: Props) {
  const bancos = useBancos();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => findBancoByName(bancos, value), [bancos, value]);

  const updatePosition = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const dropdownHeight = 320;
    const showAbove = spaceBelow < dropdownHeight && rect.top > spaceBelow;
    setDropdownStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
      ...(showAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
    });
  };

  useEffect(() => {
    // preventScroll: sin posición fija todavía, el scroll de la página lo cerraría.
    if (isOpen) { updatePosition(); inputRef.current?.focus({ preventScroll: true }); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!containerRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        setIsOpen(false); setQuery('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => { setIsOpen(false); setQuery(''); };
    // El scroll DENTRO del propio desplegable (rueda o flechas) no lo cierra.
    const onScroll = (e: Event) => {
      if (dropdownRef.current?.contains(e.target as Node)) return;
      close();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bancos;
    return bancos.filter((b) =>
      b.name.toLowerCase().includes(q) ||
      (b.code ?? '').toLowerCase().includes(q) ||
      (b.sucursal ?? '').toLowerCase().includes(q)
    );
  }, [bancos, query]);

  const handleSelect = (banco: Banco) => {
    onChange(banco.name);
    onSelectBanco?.(banco);
    setIsOpen(false);
    setQuery('');
  };

  const { activeIndex, listRef, onKeyDown, optionProps } = useListKeyboardNav({
    count: filtered.length,
    isOpen,
    resetKey: query,
    onSelect: (idx) => { if (filtered[idx]) handleSelect(filtered[idx]); },
    onEscape: () => { setIsOpen(false); setQuery(''); },
  });

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    onSelectBanco?.(null);
  };

  const dropdown = isOpen
    ? createPortal(
        <div
          ref={dropdownRef}
          style={dropdownStyle}
          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden"
        >
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto [scrollbar-width:thin]">
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center">
                <Landmark className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-400 dark:text-slate-500">
                  {query ? `Sin resultados para "${query}"` : 'Sin bancos cargados'}
                </p>
                <a href="/bancos" className="text-xs text-primary-500 underline">Configurar bancos</a>
              </div>
            ) : (
              filtered.map((b, idx) => {
                const isSelected = selected?.id === b.id;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={b.id}
                    type="button"
                    {...optionProps(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(b)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors duration-100 ${
                      isSelected
                        ? isActive ? 'bg-primary-100 dark:bg-primary-900/50' : 'bg-primary-50 dark:bg-primary-900/30'
                        : isActive ? 'bg-slate-100 dark:bg-slate-700' : ''
                    }`}
                  >
                    {b.code && (
                      <span className="font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded flex-shrink-0">
                        {b.code}
                      </span>
                    )}
                    <span className={`flex-1 text-sm truncate leading-tight ${isSelected ? 'text-primary-700 dark:text-primary-400 font-medium' : 'text-slate-800 dark:text-slate-200'}`}>
                      {b.name}
                    </span>
                    {b.sucursal && (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 flex-shrink-0">
                        Suc. {b.sucursal}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )
    : null;

  const baseCls = className ??
    'w-full text-sm px-2 py-2 rounded-lg border bg-white dark:bg-slate-700 text-slate-900 dark:text-white';

  return (
    <div>
      {label && <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{label}</label>}
      <div ref={containerRef} className="relative w-full">
        {!isOpen ? (
          <button
            type="button"
            onClick={() => { if (!disabled) setIsOpen(true); }}
            disabled={disabled}
            className={`${baseCls} flex items-center gap-2 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-500/30 ${
              error
                ? 'border-red-300 dark:border-red-700'
                : 'border-slate-300 dark:border-slate-600 focus:border-primary-400 hover:border-slate-400 dark:hover:border-slate-500'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {value ? (
              <>
                {selected?.code && (
                  <span className="font-mono text-[11px] font-semibold bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border border-primary-100 dark:border-primary-800 px-1.5 py-0.5 rounded flex-shrink-0">
                    {selected.code}
                  </span>
                )}
                <span className="flex-1 truncate text-slate-900 dark:text-slate-200">{value}</span>
                {selected?.sucursal && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 flex-shrink-0">Suc. {selected.sucursal}</span>
                )}
                {!disabled && (
                  <span
                    role="button"
                    onClick={handleClear}
                    className="flex-shrink-0 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    title="Limpiar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </span>
                )}
              </>
            ) : (
              <>
                <Landmark className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 flex-shrink-0" />
                <span className="flex-1 text-slate-400 dark:text-slate-500 truncate">{placeholder}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 flex-shrink-0" />
              </>
            )}
          </button>
        ) : (
          <div className={`${baseCls} flex items-center gap-2 focus-within:ring-2 focus-within:ring-primary-500/30 ${
            error ? 'border-red-300 dark:border-red-700' : 'border-primary-400'
          }`}>
            <Search className="w-3.5 h-3.5 text-primary-400 flex-shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Buscar banco…"
              className="flex-1 text-sm bg-transparent outline-none placeholder-slate-400 dark:placeholder-slate-500 dark:text-slate-200 min-w-0"
            />
            <button
              type="button"
              onClick={() => { setIsOpen(false); setQuery(''); }}
              className="flex-shrink-0 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {dropdown}
      </div>
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

export default BancoSelect;
