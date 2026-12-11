import { ESTAT_SELECTOR_OPTIONS, type EstatSelector } from '../../lib/pagaments-filters';

interface PagamentsEstatSelectorProps {
  // Estat seleccionat al filtre principal.
  value: EstatSelector;
  onChange: (estat: EstatSelector) => void;
}

// Selector principal d'estat dels pagaments (tots, pendent, pagat o cancel·lat).
// Es comparteix entre la pàgina de pagaments i el diàleg de pagaments d'un usuari.
export function PagamentsEstatSelector({ value, onChange }: PagamentsEstatSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Filtre per estat dels pagaments"
      className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-100 bg-surface p-1"
    >
      {ESTAT_SELECTOR_OPTIONS.map((option) => {
        const isSelected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={isSelected}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 ${
              isSelected
                ? 'bg-brand-500 text-white'
                : 'text-brand-700 hover:bg-brand-50'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
