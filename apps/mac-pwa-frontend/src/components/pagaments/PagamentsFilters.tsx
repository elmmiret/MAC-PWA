import type { CategoriaResponseDTO, MetodePagament } from 'shared';
import type { PagamentsFiltersState } from '../../lib/pagaments-filters';
import { METODE_PAGAMENT_OPTIONS } from '../../lib/pagaments-filters';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { PERIODE_FACTURACIO_EXAMPLE, isValidPeriodeFacturacio } from '../../lib/pagaments';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';
import { FilterCheckbox } from '../filters/FilterCheckbox';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';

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
  // El nom de la remesa és un concepte de l'administrador: la llista «els meus
  // pagaments» no el mostra.
  showRemesaNom?: boolean;
}

export function PagamentsFilters({
  filters,
  categories,
  today,
  activeCount,
  onFiltersChange,
  onClear,
  showCerca = true,
  showCategoria = true,
  showRemesaNom = true,
}: PagamentsFiltersProps) {
  function update(patch: Partial<PagamentsFiltersState>) {
    onFiltersChange({ ...filters, ...patch });
  }

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      {showCerca ? (
        <FilterGroup title="Cerca" columns={3}>
          <FilterField
            id="pagaments-filtre-numero-soci"
            label="Número de soci"
            hint="El número ha de coincidir sencer: «2» no correspon al «12»."
          >
            <input
              id="pagaments-filtre-numero-soci"
              type="text"
              className={filterInputClasses}
              value={filters.numeroSoci}
              maxLength={100}
              autoComplete="off"
              placeholder=""
              onChange={(event) => update({ numeroSoci: event.target.value })}
            />
          </FilterField>

          <FilterField
            id="pagaments-filtre-cerca"
            label="Nom complet"
            hint="Busca pel nom i pels cognoms de l’usuari."
          >
            <input
              id="pagaments-filtre-cerca"
              type="search"
              className={filterInputClasses}
              value={filters.cerca}
              maxLength={100}
              autoComplete="off"
              placeholder=""
              onChange={(event) => update({ cerca: event.target.value })}
            />
          </FilterField>

          <FilterField
            id="pagaments-filtre-referencia"
            label="Referència SEPA"
            hint="Referència del rebut (EndToEndId): el banc la retorna quan és retornat."
          >
            <input
              id="pagaments-filtre-referencia"
              type="search"
              className={filterInputClasses}
              value={filters.referencia}
              maxLength={100}
              autoComplete="off"
              placeholder=""
              onChange={(event) => update({ referencia: event.target.value })}
            />
          </FilterField>
        </FilterGroup>
      ) : null}

      <FilterGroup title="Quota i cobrament" columns={4}>
        {showCategoria ? (
          <FilterField
            id="pagaments-filtre-categoria"
            label="Categoria"
            hint="Categoria de la quota del pagament."
          >
            <select
              id="pagaments-filtre-categoria"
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
        ) : null}

        <FilterField id="pagaments-filtre-tipus" label="Tipus de quota">
          <select
            id="pagaments-filtre-tipus"
            className={filterInputClasses}
            value={filters.tipus}
            onChange={(event) => update({ tipus: event.target.value as PagamentsFiltersState['tipus'] })}
          >
            <option value="">Tots els tipus</option>
            {QUOTA_TIPUS.map((tipus) => (
              <option key={tipus} value={tipus}>{QUOTA_TIPUS_LABELS[tipus]}</option>
            ))}
          </select>
        </FilterField>

        <FilterField id="pagaments-filtre-metode" label="Mètode de pagament">
          <select
            id="pagaments-filtre-metode"
            className={filterInputClasses}
            value={filters.metodePagament}
            onChange={(event) => update({ metodePagament: event.target.value as MetodePagament | '' })}
          >
            <option value="">Tots els mètodes</option>
            {METODE_PAGAMENT_OPTIONS.map((opcio) => (
              <option key={opcio.value} value={opcio.value}>{opcio.label}</option>
            ))}
          </select>
        </FilterField>

        <FilterField
          id="pagaments-filtre-periode"
          label="Període facturat"
          hint={`Format AAAA-MM (per exemple, ${PERIODE_FACTURACIO_EXAMPLE}).`}
        >
          <input
            id="pagaments-filtre-periode"
            type="text"
            inputMode="numeric"
            maxLength={7}
            placeholder={PERIODE_FACTURACIO_EXAMPLE}
            aria-invalid={!isValidPeriodeFacturacio(filters.periodeFacturacio)}
            className={filterInputClasses}
            value={filters.periodeFacturacio}
            onChange={(event) => update({ periodeFacturacio: event.target.value })}
          />
        </FilterField>

        {showRemesaNom ? (
          <FilterField id="pagaments-filtre-remesa-nom" label="Nom de la remesa" hint="Només els rebuts d'una remesa el nom de la qual contingui el text.">
            <input
              id="pagaments-filtre-remesa-nom"
              type="search"
              className={filterInputClasses}
              value={filters.remesaNom}
              maxLength={100}
              autoComplete="off"
              placeholder=""
              onChange={(event) => update({ remesaNom: event.target.value })}
            />
          </FilterField>
        ) : null}

        <FilterField id="pagaments-filtre-preu-minim" label="Import mínim">
          <input
            id="pagaments-filtre-preu-minim"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.01}
            className={filterInputClasses}
            value={filters.preuMinim}
            onChange={(event) => update({ preuMinim: event.target.value })}
          />
        </FilterField>

        <FilterField id="pagaments-filtre-preu-maxim" label="Import màxim">
          <input
            id="pagaments-filtre-preu-maxim"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.01}
            className={filterInputClasses}
            value={filters.preuMaxim}
            onChange={(event) => update({ preuMaxim: event.target.value })}
          />
        </FilterField>

        <div>
          <span className="block text-sm font-medium text-text">Venciment</span>
          <div className="mt-1.5">
            <FilterCheckbox
              id="pagaments-filtre-vencuts"
              label="Només els vençuts"
              checked={filters.vencuts}
              onChange={(vencuts) => update({ vencuts })}
            />
          </div>
        </div>
      </FilterGroup>

      <FilterGroup title="Dates" columns={3}>
        <DateRangeGroup
          id="pagaments-filtre-data-venciment"
          legend="Data de venciment"
          start={filters.dataLimitInici}
          end={filters.dataLimitFi}
          today={today}
          onChange={(dataLimitInici, dataLimitFi) => update({ dataLimitInici, dataLimitFi })}
        />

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
      </FilterGroup>
    </CollapsibleFiltersPanel>
  );
}
