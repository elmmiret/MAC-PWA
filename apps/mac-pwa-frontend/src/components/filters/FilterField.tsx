import type { ReactNode } from 'react';
import { filterHintClasses, filterLabelClasses } from './filterStyles';

interface FilterFieldProps {
  // Identificador del control (per enllaçar l'etiqueta).
  id: string;
  label: string;
  // Explicació curta del filtre (opcional).
  hint?: string;
  // El control del filtre (input, select…).
  children: ReactNode;
}

// Un filtre del panel: l'etiqueta, el control i (opcionalment) una ajuda.
export function FilterField({ id, label, hint, children }: FilterFieldProps) {
  return (
    <div>
      <label className={filterLabelClasses} htmlFor={id}>{label}</label>
      {children}
      {hint ? <p className={filterHintClasses}>{hint}</p> : null}
    </div>
  );
}
