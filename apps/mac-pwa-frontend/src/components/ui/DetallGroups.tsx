import type { ReactNode } from 'react';

// Un grup de camps del detall (una secció amb el seu títol).
export interface DetallGroup<F> {
  title: string;
  fields: readonly F[];
}

interface DetallGroupsProps<T, F extends keyof T> {
  groups: readonly DetallGroup<F>[];
  labels: Record<F, string>;
  values: T;
  // Valor d'un camp, ja formatat (l'import, les dates, les llistes…).
  renderValue: (field: F, values: T) => ReactNode;
}

// Títol d'una secció del detall.
export function DetallSectionTitle({ title }: { title: string }) {
  return (
    <h3 className="bg-brand-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-brand-800 sm:px-6">
      {title}
    </h3>
  );
}

// Llista de camps agrupats en seccions, amb el títol de cada secció. És el
// format que comparteixen el diàleg de l'usuari i el del pagament: cada camp és
// una fila (etiqueta i valor) i les files de cada secció estan separades per
// línies.
export function DetallGroups<T extends object, F extends keyof T>({ groups, labels, values, renderValue }: DetallGroupsProps<T, F>) {
  return (
    <div className="divide-y divide-muted">
      {groups.map((group) => (
        <section key={group.title}>
          <DetallSectionTitle title={group.title} />
          <dl className="divide-y divide-muted">
            {group.fields.map((field) => (
              <div
                key={String(field)}
                className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] sm:gap-5 sm:px-6"
              >
                <dt className="text-sm font-medium text-text-secondary">{labels[field]}</dt>
                <dd className="min-w-0 break-words text-sm text-text">{renderValue(field, values)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
