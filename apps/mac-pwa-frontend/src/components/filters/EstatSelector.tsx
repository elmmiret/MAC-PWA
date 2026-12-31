export interface EstatSelectorOption<T extends string> {
  value: T;
  label: string;
}

interface EstatSelectorProps<T extends string> {
  // Text del grup per a los lectores de pantalla.
  ariaLabel: string;
  options: readonly EstatSelectorOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

// Selector principal d'estat (el filtre per defecte de cada pàgina). És el
// component compartit pels pagaments i les remeses.
export function EstatSelector<T extends string>({ ariaLabel, options, value, onChange }: EstatSelectorProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-100 bg-surface p-1"
    >
      {options.map((option) => {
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
