import { DIES_SETMANA } from '../../lib/categorias';

interface DiesActivitatSelectorProps {
  // Dies seleccionats (valors de l'enum DiesSetmana).
  value: string[];
  onChange: (dies: string[]) => void;
  // Identificador de l'etiqueta que dona nom al grup (aria-labelledby).
  labelId: string;
}

// Selector dels dies d'activitat: una bola per dia, sempre en l'ordre canònic de la
// setmana. Cada bola mostra l'abreviatura (Dl, Dt, Dc, Dj, Dv) i el nom complet va a
// l'etiqueta accessible i al title.
export function DiesActivitatSelector({ value, onChange, labelId }: DiesActivitatSelectorProps) {
  function toggle(dia: string) {
    onChange(value.includes(dia) ? value.filter((d) => d !== dia) : [...value, dia]);
  }

  return (
    <div role="group" aria-labelledby={labelId} className="mt-1.5 flex flex-wrap justify-center gap-2">
      {DIES_SETMANA.map((dia) => {
        const isSelected = value.includes(dia.value);
        return (
          <button
            key={dia.value}
            type="button"
            onClick={() => toggle(dia.value)}
            aria-pressed={isSelected}
            title={dia.label}
            // El nom accessible inclou l'abreviatura visible (criteri "label in name").
            aria-label={`${dia.label} (${dia.short})`}
            className={`min-h-11 min-w-11 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 ${
              isSelected
                ? 'border-brand-500 bg-brand-500 text-white ring-2 ring-brand-300'
                : 'border-brand-200 bg-surface text-brand-700 hover:bg-brand-50'
            }`}
          >
            {dia.short}
          </button>
        );
      })}
    </div>
  );
}
