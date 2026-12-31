import { DateRangeGroup } from '../filters/DateRangeGroup';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { FilterGroup } from '../filters/FilterGroup';
import type { NoticiesFiltersState } from '../../lib/noticies-filters';

interface NoticiesFiltersProps {
  filters: NoticiesFiltersState;
  today: string;
  activeCount: number;
  onFiltersChange: (filters: NoticiesFiltersState) => void;
  onClear: () => void;
}

// Panel de filtres de les notícies: només el rang de dates de publicació.
export function NoticiesFilters({ filters, today, activeCount, onFiltersChange, onClear }: NoticiesFiltersProps) {
  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <FilterGroup title="Publicació" columns={1}>
        <DateRangeGroup
          id="noticies-publicacio"
          legend="Data de publicació"
          start={filters.dataInici}
          end={filters.dataFi}
          today={today}
          onChange={(dataInici, dataFi) => onFiltersChange({ ...filters, dataInici, dataFi })}
        />
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
