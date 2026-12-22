import type { ReactNode } from 'react';

interface FilterGroupProps {
  // Títol de la secció de filtres.
  title: string;
  // Columnes de la graella del grup (1 a 4).
  columns?: 1 | 2 | 3 | 4;
  children: ReactNode;
}

const GRID_CLASSES: Record<NonNullable<FilterGroupProps['columns']>, string> = {
  1: 'grid gap-4',
  2: 'grid gap-4 md:grid-cols-2',
  3: 'grid gap-4 md:grid-cols-3',
  4: 'grid gap-4 md:grid-cols-2 lg:grid-cols-4',
};

// Un grup de filtres amb títol. Agrupa els camps relacionats perquè el panel
// quedi compacte i cada secció s'identifiqui d'un cop d'ull.
export function FilterGroup({ title, columns = 3, children }: FilterGroupProps) {
  return (
    <fieldset className="rounded-xl border border-brand-100 bg-surface/60 p-3">
      <legend className="px-1 text-sm font-semibold text-text">{title}</legend>
      <div className={GRID_CLASSES[columns]}>{children}</div>
    </fieldset>
  );
}
