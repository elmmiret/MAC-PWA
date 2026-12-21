import type { CategoriaResponseDTO } from 'shared';
import type { UsuarisFiltersState } from '../../lib/usuaris-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';

interface UsuarisFiltersProps {
  filters: UsuarisFiltersState;
  cercaInput: string;
  numeroSociInput: string;
  categories: CategoriaResponseDTO[];
  today: string;
  activeCount: number;
  onCercaInputChange: (value: string) => void;
  onNumeroSociInputChange: (value: string) => void;
  onFiltersChange: (filters: UsuarisFiltersState) => void;
  onClear: () => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function UsuarisFilters({
  filters,
  cercaInput,
  numeroSociInput,
  categories,
  today,
  activeCount,
  onCercaInputChange,
  onNumeroSociInputChange,
  onFiltersChange,
  onClear,
}: UsuarisFiltersProps) {
  function update(patch: Partial<UsuarisFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className={labelClasses} htmlFor="usuaris-filtre-numero-soci">Número de soci</label>
          <input
            id="usuaris-filtre-numero-soci"
            type="text"
            className={inputClasses}
            value={numeroSociInput}
            maxLength={100}
            autoComplete="off"
            placeholder=""
            onChange={(event) => onNumeroSociInputChange(event.target.value)}
          />
          <p className="mt-1.5 text-xs text-text-secondary">
            El número ha de coincidir sencer: «2» no correspon al «12».
          </p>
        </div>

        <div>
          <label className={labelClasses} htmlFor="usuaris-filtre-cerca">Nom complet</label>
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
            Busca pel nom i pels cognoms.
          </p>
        </div>

        <div>
          <label className={labelClasses} htmlFor="usuaris-filtre-categoria">Categoria</label>
          <select
            id="usuaris-filtre-categoria"
            className={`${inputClasses} disabled:cursor-not-allowed disabled:opacity-60`}
            value={filters.categoriaId}
            disabled={filters.senseCategoria}
            onChange={(event) => update({ categoriaId: event.target.value })}
          >
            <option value="">Totes les categories</option>
            {categories.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
            ))}
          </select>
          {filters.senseCategoria ? (
            <p className="mt-1.5 text-xs text-text-secondary">
              El filtre «Sense categoria» i el de categoria no es poden combinar.
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label
          htmlFor="usuaris-filtre-entrenador"
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors hover:border-brand-400"
        >
          <input
            id="usuaris-filtre-entrenador"
            type="checkbox"
            className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
            checked={filters.entrenador}
            onChange={(event) => update({ entrenador: event.target.checked })}
          />
          <span className="text-sm font-medium text-text">Només entrenadors</span>
        </label>

        <label
          htmlFor="usuaris-filtre-sense-categoria"
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors hover:border-brand-400"
        >
          <input
            id="usuaris-filtre-sense-categoria"
            type="checkbox"
            className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
            checked={filters.senseCategoria}
            onChange={(event) => update({
              senseCategoria: event.target.checked,
              // Los dos filtros son contradictorios: al marcar "Sense categoria"
              // se limpia la categoría seleccionada.
              categoriaId: event.target.checked ? '' : filters.categoriaId,
            })}
          />
          <span className="text-sm font-medium text-text">Sense categoria</span>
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
    </CollapsibleFiltersPanel>
  );
}
