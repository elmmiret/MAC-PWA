interface FilterCheckboxProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

// Casella de verificació d'un filtre. El text és dins de l'etiqueta perquè
// quedi alineat amb la casella (el mateix patró que el filtre «Vençuts»).
export function FilterCheckbox({ id, label, checked, onChange }: FilterCheckboxProps) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors hover:border-brand-400"
    >
      <input
        id={id}
        type="checkbox"
        className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="text-sm font-medium text-text">{label}</span>
    </label>
  );
}
