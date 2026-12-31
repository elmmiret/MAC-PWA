import { useId, useState, type ReactNode } from 'react';

interface CollapsibleFiltersPanelProps {
  title: string;
  activeCount: number;
  onClear: () => void;
  children: ReactNode;
}

// Cascarón reutilizable del panel de filtros: botó plegable, contador de filtros
// activos y botón para limpiarlos. El contenido es específico de cada entidad.
export function CollapsibleFiltersPanel({ title, activeCount, onClear, children }: CollapsibleFiltersPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const panelId = useId();

  return (
    <section className="rounded-2xl border border-brand-100 bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <span aria-hidden="true" className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▾</span>
          {title}
          {activeCount > 0 ? (
            <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">
              {activeCount}
            </span>
          ) : null}
        </button>

        {activeCount > 0 ? (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Neteja els filtres
          </button>
        ) : null}
      </div>

      {isExpanded ? (
        <div id={panelId} className="space-y-4 border-t border-brand-100 p-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}
