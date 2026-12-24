import { DateRangeGroup } from '../filters/DateRangeGroup';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';
import type { RemesesFiltersState } from '../../lib/remeses-filters';

interface RemesesFiltersProps {
  filters: RemesesFiltersState;
  today: string;
  activeCount: number;
  onFiltersChange: (filters: RemesesFiltersState) => void;
  onClear: () => void;
}

// Panel de filtres de les remeses: cerca textual i rang de dates de cobrament.
export function RemesesFilters({ filters, today, activeCount, onFiltersChange, onClear }: RemesesFiltersProps) {
  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <FilterGroup title="Cerca i cobrament" columns={2}>
        <FilterField id="remeses-cerca" label="Nom o identificador del missatge">
          <input
            id="remeses-cerca"
            type="search"
            className={filterInputClasses}
            value={filters.cerca}
            onChange={(event) => onFiltersChange({ ...filters, cerca: event.target.value })}
          />
        </FilterField>

        <DateRangeGroup
          id="remeses-cobrament"
          legend="Data de cobrament"
          start={filters.dataCobramentInici}
          end={filters.dataCobramentFi}
          today={today}
          onChange={(dataCobramentInici, dataCobramentFi) =>
            onFiltersChange({ ...filters, dataCobramentInici, dataCobramentFi })
          }
        />
      </FilterGroup>

      <FilterGroup title="Creació i enviament" columns={2}>
        <DateRangeGroup
          id="remeses-creacio"
          legend="Data de creació"
          start={filters.createdAtInici}
          end={filters.createdAtFi}
          today={today}
          onChange={(createdAtInici, createdAtFi) =>
            onFiltersChange({ ...filters, createdAtInici, createdAtFi })
          }
        />

        <DateRangeGroup
          id="remeses-enviat"
          legend="Data d'enviament"
          start={filters.enviatElInici}
          end={filters.enviatElFi}
          today={today}
          onChange={(enviatElInici, enviatElFi) =>
            onFiltersChange({ ...filters, enviatElInici, enviatElFi })
          }
        />
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
