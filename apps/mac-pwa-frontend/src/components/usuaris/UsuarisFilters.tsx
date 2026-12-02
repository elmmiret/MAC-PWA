import { useId, useState } from 'react';
import type { CategoriaResponseDTO } from 'shared';
import type { UsuarisFiltersState } from '../../lib/usuaris-filters';

interface UsuarisFiltersProps {
  filters: UsuarisFiltersState;
  cercaInput: string;
  categories: CategoriaResponseDTO[];
  today: string;
  activeCount: number;
  onCercaInputChange: (value: string) => void;
  onFiltersChange: (filters: UsuarisFiltersState) => void;
  onClear: () => void;
}

interface DateRangeGroupProps {
  id: string;
  legend: string;
  start: string;
  end: string;
  today: string;
  onChange: (start: string, end: string) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

function DateRangeGroup({ id, legend, start, end, today, onChange }: DateRangeGroupProps) {
  return (
    <fieldset className="rounded-xl border border-brand-100 bg-surface/60 p-3">
      <legend className="px-1 text-sm font-semibold text-text">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClasses} htmlFor={`${id}-inici`}>Inici</label>
          <input
            id={`${id}-inici`}
            type="date"
            className={inputClasses}
            value={start}
            max={end || today}
            onChange={(event) => onChange(event.target.value, end)}
          />
        </div>
        <div>
          <label className={labelClasses} htmlFor={`${id}-fi`}>Fi</label>
          <input
            id={`${id}-fi`}
            type="date"
            className={inputClasses}
            value={end}
            min={start || undefined}
            max={today}
            onChange={(event) => onChange(start, event.target.value)}
          />
        </div>
      </div>
    </fieldset>
  );
}

export function UsuarisFilters({
  filters,
  cercaInput,
  categories,
  today,
  activeCount,
  onCercaInputChange,
  onFiltersChange,
  onClear,
}: UsuarisFiltersProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const panelId = useId();

  function update(patch: Partial<UsuarisFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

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
          Filtres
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
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="usuaris-filtre-cerca">Nom complet / Correu</label>
              <input
                id="usuaris-filtre-cerca"
                type="search"
                className={inputClasses}
                value={cercaInput}
                maxLength={100}
                autoComplete="off"
                placeholder=""
                onChange={(event) => onCercaInputChange(event.target.value)}
              />
              <p className="mt-1.5 text-xs text-text-secondary">
                Buscar pel nom, cognoms i correu principal.
              </p>
            </div>

            <div>
              <label className={labelClasses} htmlFor="usuaris-filtre-categoria">Categoria</label>
              <select
                id="usuaris-filtre-categoria"
                className={inputClasses}
                value={filters.categoriaId}
                onChange={(event) => update({ categoriaId: event.target.value })}
              >
                <option value="">Totes les categories</option>
                {categories.map((categoria) => (
                  <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              id="usuaris-filtre-entrenador"
              type="checkbox"
              className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
              checked={filters.entrenador}
              onChange={(event) => update({ entrenador: event.target.checked })}
            />
            <label className="min-h-11 text-sm font-medium text-text" htmlFor="usuaris-filtre-entrenador">
              Només entrenadors
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <DateRangeGroup
              id="usuaris-filtre-data-inscripcio"
              legend="Data d’inscripció"
              start={filters.dataInscripcioInici}
              end={filters.dataInscripcioFi}
              today={today}
              onChange={(dataInscripcioInici, dataInscripcioFi) => update({ dataInscripcioInici, dataInscripcioFi })}
            />
            <DateRangeGroup
              id="usuaris-filtre-data-baixa"
              legend="Data de baixa"
              start={filters.dataBaixaInici}
              end={filters.dataBaixaFi}
              today={today}
              onChange={(dataBaixaInici, dataBaixaFi) => update({ dataBaixaInici, dataBaixaFi })}
            />
            <DateRangeGroup
              id="usuaris-filtre-data-alta-prova"
              legend="Data d’alta a la prova"
              start={filters.dataAltaProvaInici}
              end={filters.dataAltaProvaFi}
              today={today}
              onChange={(dataAltaProvaInici, dataAltaProvaFi) => update({ dataAltaProvaInici, dataAltaProvaFi })}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
