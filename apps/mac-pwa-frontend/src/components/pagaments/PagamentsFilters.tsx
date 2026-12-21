import type { CategoriaResponseDTO, MetodePagament, RemesaResponseDTO } from 'shared';
import type { PagamentsFiltersState } from '../../lib/pagaments-filters';
import { METODE_PAGAMENT_OPTIONS } from '../../lib/pagaments-filters';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { PERIODE_FACTURACIO_EXAMPLE, isValidPeriodeFacturacio } from '../../lib/pagaments';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';

interface PagamentsFiltersProps {
  filters: PagamentsFiltersState;
  categories: CategoriaResponseDTO[];
  // Remeses SEPA per poder filtrar pels rebuts d'una remesa concreta. Si no es
  // passen (diàleg de pagaments d'un usuari), el filtre de remesa no es mostra.
  remeses?: RemesaResponseDTO[];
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
  remeses,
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

  const numeroSociField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-numero-soci">Número de soci</label>
      <input
        id="pagaments-filtre-numero-soci"
        type="text"
        className={inputClasses}
        value={filters.numeroSoci}
        maxLength={100}
        autoComplete="off"
        placeholder=""
        onChange={(event) => update({ numeroSoci: event.target.value })}
      />
      <p className="mt-1.5 text-xs text-text-secondary">
        El número ha de coincidir sencer: «2» no correspon al «12».
      </p>
    </div>
  );

  const cercaField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-cerca">Nom complet</label>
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
        Busca pel nom i pels cognoms de l’usuari.
      </p>
    </div>
  );

  const referenciaField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-referencia">Referència SEPA</label>
      <input
        id="pagaments-filtre-referencia"
        type="search"
        className={inputClasses}
        value={filters.referencia}
        maxLength={100}
        autoComplete="off"
        placeholder=""
        onChange={(event) => update({ referencia: event.target.value })}
      />
      <p className="mt-1.5 text-xs text-text-secondary">
        Referència del rebut (EndToEndId): el banc la retorna quan és retornat.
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

  const metodeField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-metode">Mètode de pagament</label>
      <select
        id="pagaments-filtre-metode"
        className={inputClasses}
        value={filters.metodePagament}
        onChange={(event) => update({ metodePagament: event.target.value as MetodePagament | '' })}
      >
        <option value="">Tots els mètodes</option>
        {METODE_PAGAMENT_OPTIONS.map((opcio) => (
          <option key={opcio.value} value={opcio.value}>{opcio.label}</option>
        ))}
      </select>
    </div>
  );

  const periodeField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-periode">Període facturat</label>
      <input
        id="pagaments-filtre-periode"
        type="text"
        inputMode="numeric"
        maxLength={7}
        placeholder={PERIODE_FACTURACIO_EXAMPLE}
        aria-invalid={!isValidPeriodeFacturacio(filters.periodeFacturacio)}
        className={inputClasses}
        value={filters.periodeFacturacio}
        onChange={(event) => update({ periodeFacturacio: event.target.value })}
      />
      <p className="mt-1.5 text-xs text-text-secondary">
        Format AAAA-MM (per exemple, {PERIODE_FACTURACIO_EXAMPLE}).
      </p>
    </div>
  );

  const remesaField = (
    <div>
      <label className={labelClasses} htmlFor="pagaments-filtre-remesa">Remesa SEPA</label>
      <select
        id="pagaments-filtre-remesa"
        className={inputClasses}
        value={filters.remesaId}
        onChange={(event) => update({ remesaId: event.target.value })}
      >
        <option value="">Totes les remeses</option>
        {(remeses ?? []).map((remesa) => (
          <option key={remesa.id} value={remesa.id}>{remesa.nom}</option>
        ))}
      </select>
      <p className="mt-1.5 text-xs text-text-secondary">
        Només els rebuts que han entrat en aquesta remesa.
      </p>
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
  // en files de tres. Sense elles (diàleg d'un usuari) el tipus, el venciment i
  // els preus comparteixen una fila de quatre.
  const mostraCercaOCategoria = showCerca || showCategoria;

  return (
    <CollapsibleFiltersPanel title="Filtres" activeCount={activeCount} onClear={onClear}>
      {mostraCercaOCategoria ? (
        <>
          {showCerca ? (
            <div className="grid gap-4 md:grid-cols-3">
              {numeroSociField}
              {cercaField}
              {referenciaField}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-3">
            {showCategoria ? categoriaField : null}
            {tipusField}
            {metodeField}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {vencutsField}
            {preuMinimField}
            {preuMaximField}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {periodeField}
            {remesaField}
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
