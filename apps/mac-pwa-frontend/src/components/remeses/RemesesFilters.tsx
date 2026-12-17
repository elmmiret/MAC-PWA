import { DateRangeGroup } from '../filters/DateRangeGroup';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import type { RemesesFiltersState } from '../../lib/remeses-filters';

interface RemesesFiltersProps {
  filters: RemesesFiltersState;
  today: string;
  activeCount: number;
  onFiltersChange: (filters: RemesesFiltersState) => void;
  onClear: () => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

// Panel de filtres de les remeses: cerca textual i rang de dates de cobrament.
export function RemesesFilters({ filters, today, activeCount, onFiltersChange, onClear }: RemesesFiltersProps) {
  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <div>
        <label className={labelClasses} htmlFor="remeses-cerca">Nom o identificador del missatge</label>
        <input
          id="remeses-cerca"
          type="search"
          className={inputClasses}
          value={filters.cerca}
          onChange={(event) => onFiltersChange({ ...filters, cerca: event.target.value })}
        />
      </div>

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
    </CollapsibleFiltersPanel>
  );
}
