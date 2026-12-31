import type { CategoriaResponseDTO } from 'shared';
import type { QuotaConfigFiltersState } from '../../lib/quota-config-filters';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS, isValidTemporada, sanitizeYear } from '../../lib/quota-config-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterHintClasses, filterInputClasses, filterLabelClasses } from '../filters/filterStyles';

interface QuotaConfigsFiltersProps {
  filters: QuotaConfigFiltersState;
  categories: CategoriaResponseDTO[];
  activeCount: number;
  onFiltersChange: (filters: QuotaConfigFiltersState) => void;
  onClear: () => void;
}

export function QuotaConfigsFilters({
  filters,
  categories,
  activeCount,
  onFiltersChange,
  onClear,
}: QuotaConfigsFiltersProps) {
  function update(patch: Partial<QuotaConfigFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

  // El año final tiene que ser exactamente el inicial + 1.
  const temporadaCompleta = filters.temporadaAnyInici !== '' && filters.temporadaAnyFi !== '';
  const temporadaInvalida = temporadaCompleta
    && !isValidTemporada(filters.temporadaAnyInici, filters.temporadaAnyFi);

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      <FilterGroup title="Cerca" columns={3}>
        <FilterField id="quotes-filtre-categoria" label="Categoria">
          <select
            id="quotes-filtre-categoria"
            className={filterInputClasses}
            value={filters.categoriaId}
            onChange={(event) => update({ categoriaId: event.target.value })}
          >
            <option value="">Totes les categories</option>
            {categories.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
            ))}
          </select>
        </FilterField>

        <FilterField id="quotes-filtre-tipus" label="Tipus">
          <select
            id="quotes-filtre-tipus"
            className={filterInputClasses}
            value={filters.tipus}
            onChange={(event) => update({ tipus: event.target.value })}
          >
            <option value="">Tots els tipus</option>
            {QUOTA_TIPUS.map((tipus) => (
              <option key={tipus} value={tipus}>{QUOTA_TIPUS_LABELS[tipus]}</option>
            ))}
          </select>
        </FilterField>

        <FilterField
          id="quotes-filtre-nom"
          label="Nom"
          hint="Mostra les quotes el nom de les quals conté el text."
        >
          <input
            id="quotes-filtre-nom"
            type="search"
            className={filterInputClasses}
            value={filters.nom}
            maxLength={100}
            autoComplete="off"
            placeholder="Configuració Quota…"
            onChange={(event) => update({ nom: event.target.value })}
          />
        </FilterField>
      </FilterGroup>

      <FilterGroup title="Temporada i preu" columns={2}>
        <fieldset className="rounded-xl border border-brand-100 bg-surface/60 p-3">
          <legend className="px-1 text-sm font-semibold text-text">Temporada</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={filterLabelClasses} htmlFor="quotes-filtre-temporada-inici">Any inicial</label>
              <input
                id="quotes-filtre-temporada-inici"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={filterInputClasses}
                value={filters.temporadaAnyInici}
                onChange={(event) => update({ temporadaAnyInici: sanitizeYear(event.target.value) })}
              />
            </div>
            <div>
              <label className={filterLabelClasses} htmlFor="quotes-filtre-temporada-fi">Any final</label>
              <input
                id="quotes-filtre-temporada-fi"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={filterInputClasses}
                value={filters.temporadaAnyFi}
                aria-invalid={temporadaInvalida}
                onChange={(event) => update({ temporadaAnyFi: sanitizeYear(event.target.value) })}
              />
            </div>
          </div>
          <p className={`mt-1.5 text-xs ${temporadaInvalida ? 'text-red-700' : filterHintClasses}`}>
            {temporadaInvalida
              ? 'L’any final ha de ser l’inicial + 1.'
              : 'L’any final ha de ser l’inicial + 1 (per exemple, 2024 i 2025). El filtre s’aplica quan els dos anys són vàlids.'}
          </p>
        </fieldset>

        <FilterField
          id="quotes-filtre-preu"
          label="Import mínim"
          hint="Mostra les quotes amb aquest preu o un de superior."
        >
          <input
            id="quotes-filtre-preu"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.01}
            className={filterInputClasses}
            value={filters.preuMinim}
            onChange={(event) => update({ preuMinim: event.target.value })}
          />
        </FilterField>
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
