import type { CategoriaResponseDTO } from 'shared';
import {
  PROVA_TIPUS_LABELS,
  PROVA_TIPUS_VALORS,
  RANKING_SEXE_LABELS,
  type RankingsFiltersState,
} from '../../lib/rankings-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';

interface RankingsFiltersProps {
  filters: RankingsFiltersState;
  // Text que es mostra al camp de cerca (pot diferir del que s'envia al
  // backend, que va amb retard).
  nomInput: string;
  // Categories del club. El selector només el veu l'administrador: l'endpoint
  // de les categories és d'administració.
  categories: CategoriaResponseDTO[];
  showCategoria: boolean;
  activeCount: number;
  onNomInputChange: (value: string) => void;
  onFiltersChange: (filters: RankingsFiltersState) => void;
  onClear: () => void;
}

export function RankingsFilters({
  filters,
  nomInput,
  categories,
  showCategoria,
  activeCount,
  onNomInputChange,
  onFiltersChange,
  onClear,
}: RankingsFiltersProps) {
  function update(patch: Partial<RankingsFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <FilterGroup title="Cerca" columns={1}>
        <FilterField
          id="rankings-filtre-nom"
          label="Nom del ranking"
          hint="Busca pel nom del ranking (coincidència parcial)."
        >
          <input
            id="rankings-filtre-nom"
            type="search"
            className={filterInputClasses}
            value={nomInput}
            maxLength={100}
            autoComplete="off"
            placeholder=""
            onChange={(event) => onNomInputChange(event.target.value)}
          />
        </FilterField>
      </FilterGroup>

      <FilterGroup title="Categoria i sexe" columns={2}>
        {showCategoria ? (
          <FilterField id="rankings-filtre-categoria" label="Categoria">
            <select
              id="rankings-filtre-categoria"
              className={filterInputClasses}
              value={filters.categoriaId}
              onChange={(event) => update({ categoriaId: event.target.value })}
            >
              <option value="">Totes les categories</option>
              {categories.map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.tipus}
                </option>
              ))}
            </select>
          </FilterField>
        ) : null}

        <FilterField id="rankings-filtre-sexe" label="Sexe">
          <select
            id="rankings-filtre-sexe"
            className={filterInputClasses}
            value={filters.sexe}
            onChange={(event) => update({ sexe: event.target.value as RankingsFiltersState['sexe'] })}
          >
            <option value="">Tots</option>
            {(Object.keys(RANKING_SEXE_LABELS) as (keyof typeof RANKING_SEXE_LABELS)[]).map((sexe) => (
              <option key={sexe} value={sexe}>
                {RANKING_SEXE_LABELS[sexe]}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterGroup>

      <FilterGroup title="Prova" columns={1}>
        <FilterField
          id="rankings-filtre-tipus"
          label="Tipus de prova"
          hint="El tipus el decideix com s'ordenen les marques i com es mostren."
        >
          <select
            id="rankings-filtre-tipus"
            className={filterInputClasses}
            value={filters.tipus}
            onChange={(event) => update({ tipus: event.target.value as RankingsFiltersState['tipus'] })}
          >
            <option value="">Tots els tipus</option>
            {PROVA_TIPUS_VALORS.map((tipus) => (
              <option key={tipus} value={tipus}>
                {PROVA_TIPUS_LABELS[tipus]}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
