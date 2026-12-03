import { DIES_SETMANA } from '../../lib/categorias';

interface DiesActivitatBadgesProps {
  // Dies de la categoria (valors de l'enum DiesSetmana).
  value: string[];
}

// Versió de només lectura de les boles dels dies: les cinc sempre visibles, amb els dies
// de la categoria marcats. No són botons, així que no es poden seleccionar.
export function DiesActivitatBadges({ value }: DiesActivitatBadgesProps) {
  const selectedLabels = DIES_SETMANA.filter((dia) => value.includes(dia.value)).map((dia) => dia.label);

  return (
    <span className="flex flex-wrap items-center gap-1">
      {DIES_SETMANA.map((dia) => {
        const isSelected = value.includes(dia.value);
        return (
          <span
            key={dia.value}
            // Les boles són decoratives: el text que llegeix un lector de pantalla
            // és el de sota, amb els noms complets dels dies.
            aria-hidden="true"
            title={dia.label}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold ${
              isSelected
                ? 'border-brand-500 bg-brand-500 text-white'
                : 'border-brand-100 bg-surface text-brand-200'
            }`}
          >
            {dia.short}
          </span>
        );
      })}
      <span className="sr-only">
        {selectedLabels.length > 0 ? selectedLabels.join(', ') : 'Sense dies definits'}
      </span>
    </span>
  );
}
