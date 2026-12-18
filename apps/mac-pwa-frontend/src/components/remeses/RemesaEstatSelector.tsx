import { REMESA_ESTAT_SELECTOR_OPTIONS, type RemesaEstatSelector } from '../../lib/remeses-filters';

interface RemesaEstatSelectorProps {
  // Estat seleccionat al filtre principal.
  value: RemesaEstatSelector;
  onChange: (estat: RemesaEstatSelector) => void;
}

// Selector principal d'estat de les remeses (totes, generades, enviades,
// conciliades o anul·lades).
export function RemesaEstatSelector({ value, onChange }: RemesaEstatSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Filtre per estat de les remeses"
      className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-100 bg-surface p-1"
    >
      {REMESA_ESTAT_SELECTOR_OPTIONS.map((option) => {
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
