import type { CategoriaResponseDTO } from 'shared';
import type { QuotaConfigFiltersState } from '../../lib/quota-config-filters';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS, isValidTemporada, sanitizeYear } from '../../lib/quota-config-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';

interface QuotaConfigsFiltersProps {
  filters: QuotaConfigFiltersState;
  categories: CategoriaResponseDTO[];
  activeCount: number;
  onFiltersChange: (filters: QuotaConfigFiltersState) => void;
  onClear: () => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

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
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className={labelClasses} htmlFor="quotes-filtre-categoria">Categoria</label>
          <select
            id="quotes-filtre-categoria"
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

        <div>
          <label className={labelClasses} htmlFor="quotes-filtre-tipus">Tipus</label>
          <select
            id="quotes-filtre-tipus"
            className={inputClasses}
            value={filters.tipus}
            onChange={(event) => update({ tipus: event.target.value })}
          >
            <option value="">Tots els tipus</option>
            {QUOTA_TIPUS.map((tipus) => (
              <option key={tipus} value={tipus}>{QUOTA_TIPUS_LABELS[tipus]}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClasses} htmlFor="quotes-filtre-nom">Nom</label>
          <input
            id="quotes-filtre-nom"
            type="search"
            className={inputClasses}
            value={filters.nom}
            maxLength={100}
            autoComplete="off"
            placeholder="Configuració Quota…"
            onChange={(event) => update({ nom: event.target.value })}
          />
          <p className="mt-1.5 text-xs text-text-secondary">
            Mostra les quotes el nom de les quals conté el text.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <fieldset className="rounded-xl border border-brand-100 bg-surface/60 p-3">
          <legend className="px-1 text-sm font-semibold text-text">Temporada</legend>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClasses} htmlFor="quotes-filtre-temporada-inici">Any inicial</label>
              <input
                id="quotes-filtre-temporada-inici"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={inputClasses}
                value={filters.temporadaAnyInici}
                onChange={(event) => update({ temporadaAnyInici: sanitizeYear(event.target.value) })}
              />
            </div>
            <div>
              <label className={labelClasses} htmlFor="quotes-filtre-temporada-fi">Any final</label>
              <input
                id="quotes-filtre-temporada-fi"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                className={inputClasses}
                value={filters.temporadaAnyFi}
                aria-invalid={temporadaInvalida}
                onChange={(event) => update({ temporadaAnyFi: sanitizeYear(event.target.value) })}
              />
            </div>
          </div>
          <p className={`mt-1.5 text-xs ${temporadaInvalida ? 'text-red-700' : 'text-text-secondary'}`}>
            {temporadaInvalida
              ? 'L’any final ha de ser l’inicial + 1.'
              : 'L’any final ha de ser l’inicial + 1 (per exemple, 2024 i 2025). El filtre s’aplica quan els dos anys són vàlids.'}
          </p>
        </fieldset>

        <div>
          <label className={labelClasses} htmlFor="quotes-filtre-preu">Import mínim</label>
          <input
            id="quotes-filtre-preu"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.01}
            className={inputClasses}
            value={filters.preuMinim}
            onChange={(event) => update({ preuMinim: event.target.value })}
          />
          <p className="mt-1.5 text-xs text-text-secondary">
            Mostra les quotes amb aquest preu o un de superior.
          </p>
        </div>
      </div>
    </CollapsibleFiltersPanel>
  );
}
