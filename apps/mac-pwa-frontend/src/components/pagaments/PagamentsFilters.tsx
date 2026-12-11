import type { CategoriaResponseDTO } from 'shared';
import type { PagamentsFiltersState } from '../../lib/pagaments-filters';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';

interface PagamentsFiltersProps {
  filters: PagamentsFiltersState;
  categories: CategoriaResponseDTO[];
  today: string;
  activeCount: number;
  onFiltersChange: (filters: PagamentsFiltersState) => void;
  onClear: () => void;
  // El diàleg de pagaments d'un usuari concreta no mostra la cerca lliure ni el
  // filtre de categoria: l'usuari ja veu els seus pagaments i la categoria del
  // pagament no interessa.
  showCerca?: boolean;
  showCategoria?: boolean;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function PagamentsFilters({
  filters,
  categories,
  today,
  activeCount,
  onFiltersChange,
  onClear,
  showCerca = true,
  showCategoria = true,
}: PagamentsFiltersProps) {
  function update(patch: Partial<PagamentsFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

  const cercaField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-cerca">Nom complet / Correu</label>
      <input
        id="pagaments-filtre-cerca"
        type="search"
        className={inputClasses}
        value={filters.cerca}
        maxLength={100}
        autoComplete="off"
        placeholder=""
        onChange={(event) => update({ cerca: event.target.value })}
      />
      <p className="mt-1.5 text-xs text-text-secondary">
        Busca pel nom, cognoms i correu principal de l’usuari.
      </p>
    </div>
  );

  const categoriaField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-categoria">Categoria</label>
      <select
        id="pagaments-filtre-categoria"
        className={inputClasses}
        value={filters.categoriaId}
        onChange={(event) => update({ categoriaId: event.target.value })}
      >
        <option value="">Totes les categories</option>
        {categories.map((categoria) => (
          <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
        ))}
      </select>
      <p className="mt-1.5 text-xs text-text-secondary">
        Categoria de la quota del pagament.
      </p>
    </div>
  );

  const tipusField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-tipus">Tipus de quota</label>
      <select
        id="pagaments-filtre-tipus"
        className={inputClasses}
        value={filters.tipus}
        onChange={(event) => update({ tipus: event.target.value as PagamentsFiltersState['tipus'] })}
      >
        <option value="">Tots els tipus</option>
        {QUOTA_TIPUS.map((tipus) => (
          <option key={tipus} value={tipus}>{QUOTA_TIPUS_LABELS[tipus]}</option>
        ))}
      </select>
    </div>
  );

  const vencutsField = (
    <div>
      <span className={labelClasses}>Venciment</span>
      <label
        htmlFor="pagaments-filtre-vencuts"
        className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-brand-200 bg-surface px-3 transition-colors hover:border-brand-400"
      >
        <input
          id="pagaments-filtre-vencuts"
          type="checkbox"
          className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          checked={filters.vencuts}
          onChange={(event) => update({ vencuts: event.target.checked })}
        />
        <span className="text-sm text-text">Només els vençuts</span>
      </label>
      <p className="mt-1.5 text-xs text-text-secondary">
        Pagaments el venciment dels quals ja ha passat.
      </p>
    </div>
  );

  const preuMinimField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-preu-minim">Import mínim</label>
      <input
        id="pagaments-filtre-preu-minim"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.01}
        className={inputClasses}
        value={filters.preuMinim}
        onChange={(event) => update({ preuMinim: event.target.value })}
      />
    </div>
  );

  const preuMaximField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-preu-maxim">Import màxim</label>
      <input
        id="pagaments-filtre-preu-maxim"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.01}
        className={inputClasses}
        value={filters.preuMaxim}
        onChange={(event) => update({ preuMaxim: event.target.value })}
      />
    </div>
  );

  // Amb la cerca i la categoria (pàgina de pagaments) els filtres es reparteixen
  // en tres files de tres i dues de dates. Sense elles (diàleg d'un usuari) el
  // tipus, el venciment i els preus comparteixen una fila de quatre.
  const mostraCercaOCategoria = showCerca || showCategoria;

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      {mostraCercaOCategoria ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {showCerca ? cercaField : null}
            {showCategoria ? categoriaField : null}
            {tipusField}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {vencutsField}
            {preuMinimField}
            {preuMaximField}
          </div>
        </>
      ) : (
        <div className="grid gap-4 md:grid-cols-4">
          {tipusField}
          {vencutsField}
          {preuMinimField}
          {preuMaximField}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <DateRangeGroup
          id="pagaments-filtre-data-creacio"
          legend="Data de creació"
          start={filters.dataCreacioInici}
          end={filters.dataCreacioFi}
          today={today}
          onChange={(dataCreacioInici, dataCreacioFi) => update({ dataCreacioInici, dataCreacioFi })}
        />

        <DateRangeGroup
          id="pagaments-filtre-data-pagament"
          legend="Data de pagament"
          start={filters.dataPagamentInici}
          end={filters.dataPagamentFi}
          today={today}
          onChange={(dataPagamentInici, dataPagamentFi) => update({ dataPagamentInici, dataPagamentFi })}
        />
      </div>
    </CollapsibleFiltersPanel>
  );
}
