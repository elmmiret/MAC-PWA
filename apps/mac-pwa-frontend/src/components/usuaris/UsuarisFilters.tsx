import type { CategoriaResponseDTO } from 'shared';
import type { UsuarisFiltersState } from '../../lib/usuaris-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';
import { FilterCheckbox } from '../filters/FilterCheckbox';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';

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
      <FilterGroup title="Cerca" columns={2}>
        <FilterField
          id="usuaris-filtre-numero-soci"
          label="Número de soci"
          hint="El número ha de coincidir sencer: «2» no correspon al «12»."
        >
          <input
            id="usuaris-filtre-numero-soci"
            type="text"
            className={filterInputClasses}
            value={numeroSociInput}
            maxLength={100}
            autoComplete="off"
            placeholder=""
            onChange={(event) => onNumeroSociInputChange(event.target.value)}
          />
        </FilterField>

        <FilterField
          id="usuaris-filtre-cerca"
          label="Nom complet"
          hint="Busca pel nom i pels cognoms."
        >
          <input
            id="usuaris-filtre-cerca"
            type="search"
            className={filterInputClasses}
            value={cercaInput}
            maxLength={100}
            autoComplete="off"
            placeholder=""
            onChange={(event) => onCercaInputChange(event.target.value)}
          />
        </FilterField>
      </FilterGroup>

      <FilterGroup title="Categoria" columns={3}>
        <FilterField
          id="usuaris-filtre-categoria"
          label="Categoria"
          hint={
            filters.senseCategoria
              ? 'El filtre «Sense categoria» i el de categoria no es poden combinar.'
              : undefined
          }
        >
          <select
            id="usuaris-filtre-categoria"
            className={`${filterInputClasses} disabled:cursor-not-allowed disabled:opacity-60`}
            value={filters.categoriaId}
            disabled={filters.senseCategoria}
            onChange={(event) => update({ categoriaId: event.target.value })}
          >
            <option value="">Totes les categories</option>
            {categories.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
            ))}
          </select>
        </FilterField>

        <FilterCheckbox
          id="usuaris-filtre-entrenador"
          label="Només entrenadors"
          checked={filters.entrenador}
          onChange={(entrenador) => update({ entrenador })}
        />

        <FilterCheckbox
          id="usuaris-filtre-sense-categoria"
          label="Sense categoria"
          checked={filters.senseCategoria}
          onChange={(senseCategoria) =>
            update({
              senseCategoria,
              // Los dos filtros son contradictorios: al marcar "Sense categoria"
              // se limpia la categoría seleccionada.
              categoriaId: senseCategoria ? '' : filters.categoriaId,
            })
          }
        />
      </FilterGroup>

      <FilterGroup title="Dates" columns={3}>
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
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
