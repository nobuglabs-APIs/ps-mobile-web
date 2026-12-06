import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { listCategories, type Category } from '../../api/psMobile';

export type CategoryLeadingOption = {
  value: string;
  label: string;
};

const PAGE_SIZE = 50;

export function CategorySelect({
  workspaceId,
  value,
  onChange,
  leadingOptions = [],
  valueLabel,
  placeholder = 'Selecionar categoria',
  ariaLabel = 'Categoria',
}: {
  workspaceId: string;
  value: string;
  onChange: (value: string) => void;
  leadingOptions?: CategoryLeadingOption[];
  valueLabel?: string | null;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);

  useEffect(() => {
    if (!open) return;
    const current = ++sequence.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      void listCategories(workspaceId, query, 1, PAGE_SIZE)
        .then((result) => {
          if (sequence.current !== current) return;
          setOptions(result.items);
          setTotal(result.total);
        })
        .catch((reason: unknown) => {
          if (sequence.current !== current) return;
          setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as categorias.');
        })
        .finally(() => {
          if (sequence.current === current) setLoading(false);
        });
    }, query ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [open, query, workspaceId]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectedLeading = leadingOptions.find((option) => option.value === value);
  const selectedOption = options.find((option) => option.id === value);
  const label = selectedLeading?.label ?? selectedOption?.name ?? (value ? valueLabel || 'Categoria selecionada' : placeholder);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="category-select" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className="category-select__trigger"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span>{label}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="category-select__menu">
          <label className="category-select__search">
            <Search size={15} />
            <input
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                const first = options[0];
                if (first) choose(first.id);
              }}
              placeholder="Pesquisar categorias"
              value={query}
            />
          </label>
          {error && <p className="category-select__hint category-select__hint--error">{error}</p>}
          <ul className="category-select__list" role="listbox">
            {leadingOptions.map((option) => (
              <li key={`leading-${option.value}`}>
                <button
                  aria-selected={value === option.value}
                  className={`category-select__option${value === option.value ? ' category-select__option--selected' : ''}`}
                  onClick={() => choose(option.value)}
                  role="option"
                  type="button"
                >
                  <span>{option.label}</span>
                  {value === option.value && <Check size={14} />}
                </button>
              </li>
            ))}
            {options.map((option) => (
              <li key={option.id}>
                <button
                  aria-selected={value === option.id}
                  className={`category-select__option${value === option.id ? ' category-select__option--selected' : ''}`}
                  onClick={() => choose(option.id)}
                  role="option"
                  type="button"
                >
                  <span>{option.name}</span>
                  {value === option.id && <Check size={14} />}
                </button>
              </li>
            ))}
            {loading && <li className="category-select__hint">A carregar…</li>}
            {!loading && !error && options.length === 0 && <li className="category-select__hint">Nenhuma categoria encontrada.</li>}
          </ul>
          {total > options.length && <p className="category-select__hint">A mostrar os primeiros {PAGE_SIZE}. Pesquise para refinar.</p>}
        </div>
      )}
    </div>
  );
}
