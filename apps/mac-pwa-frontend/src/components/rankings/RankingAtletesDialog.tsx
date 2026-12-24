import { useEffect, useMemo, useRef, useState } from 'react';
import type { AtletaRankingListResponseDTO, RankingListResponseDTO } from 'shared';
import { useAuth } from '../../hooks/useAuth';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PAGE_SIZE, useInfiniteList } from '../../hooks/useInfiniteList';
import {
  EMPTY_ATLETA_RANKINGS_FILTERS,
  buildAtletaRankingsApiQuery,
  countActiveAtletaRankingsFilters,
  type AtletaRankingsFiltersState,
} from '../../lib/atleta-rankings-filters';
import { PROVA_TIPUS_LABELS, RANKING_SEXE_LABELS, type ProvaTipus } from '../../lib/rankings-filters';
import { formatDate } from '../../lib/format';
import { todayInAppTimeZone } from '../../lib/date';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { InfiniteListPagination } from '../ui/InfiniteListPagination';
import { TableHeader } from '../ui/TableHeader';

interface RankingAtletesDialogProps {
  ranking: RankingListResponseDTO;
  onClose: () => void;
}

// Nom complet de l'atleta (les parts que no són buides, unides per un espai).
function buildNom(atleta: AtletaRankingListResponseDTO): string {
  return [atleta.nom, atleta.cognom1, atleta.cognom2].filter(Boolean).join(' ');
}

/**
 * Diàleg amb els atletes d'un ranking.
 *
 * La llista és la mateixa de l'administrador: paginada amb cursor, ordenada
 * pel millor resultat (el backend ho fa segons el tipus de la prova) i filtrada
 * pel nom de l'atleta, la localitat i la data de la marca.
 */
export function RankingAtletesDialog({ ranking, onClose }: RankingAtletesDialogProps) {
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [filters, setFilters] = useState<AtletaRankingsFiltersState>(EMPTY_ATLETA_RANKINGS_FILTERS);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  const [cercaInput, setCercaInput] = useState('');
  const cercaDebounced = useDebouncedValue(cercaInput, 300);

  const queryFilters = useMemo(
    () => ({ ...filters, cerca: cercaDebounced }),
    [filters, cercaDebounced],
  );

  const atletesQuery = useInfiniteList<AtletaRankingListResponseDTO>({
    queryKey: ['atletaRankings', 'infinite', ranking.id, queryFilters],
    endpoint: '/atletaRankings/paginated',
    params: buildAtletaRankingsApiQuery(queryFilters, ranking.id, PAGE_SIZE),
    enabled: Boolean(user),
  });

  const atletes = atletesQuery.items;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const tipusLabel = PROVA_TIPUS_LABELS[ranking.tipus as ProvaTipus] ?? ranking.tipus;
  const sexeLabel = RANKING_SEXE_LABELS[ranking.sexe as 'M' | 'F'] ?? ranking.sexe;
  const activeFilterCount = countActiveAtletaRankingsFilters(filters);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ranking-atletes-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="ranking-atletes-title" className="text-lg font-bold text-text">
            {ranking.nom}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {ranking.categoriaTipus} · {ranking.provaNom} · {tipusLabel} · {sexeLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tanca el diàleg"
          className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          Tanca
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
        <CollapsibleFiltersPanel
          title="Filtres"
          activeCount={activeFilterCount}
          onClear={() => {
            setFilters(EMPTY_ATLETA_RANKINGS_FILTERS);
            setCercaInput('');
          }}
        >
          <FilterGroup title="Cerca" columns={2}>
            <FilterField
              id="atletes-filtre-cerca"
              label="Nom complet"
              hint="Busca pel nom i pels cognoms de l'atleta."
            >
              <input
                id="atletes-filtre-cerca"
                type="search"
                className={filterInputClasses}
                value={cercaInput}
                maxLength={100}
                autoComplete="off"
                placeholder=""
                onChange={(event) => setCercaInput(event.target.value)}
              />
            </FilterField>

            <FilterField id="atletes-filtre-localitat" label="Localitat">
              <input
                id="atletes-filtre-localitat"
                type="search"
                className={filterInputClasses}
                value={filters.localitat}
                maxLength={100}
                autoComplete="off"
                placeholder=""
                onChange={(event) => setFilters({ ...filters, localitat: event.target.value })}
              />
            </FilterField>
          </FilterGroup>

          <DateRangeGroup
            id="atletes-filtre-data"
            legend="Data de la marca"
            start={filters.dataMarcaInici}
            end={filters.dataMarcaFi}
            today={todayInAppTimeZone()}
            onChange={(start, end) => setFilters({ ...filters, dataMarcaInici: start, dataMarcaFi: end })}
          />
        </CollapsibleFiltersPanel>

        {atletesQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant els atletes…" /> : null}

        {atletesQuery.isError ? (
          <QueryError
            message="No s’han pogut carregar els atletes del ranking. Comprova la connexió i torna-ho a provar."
            onRetry={() => void atletesQuery.refetch()}
            isRetrying={atletesQuery.isRefetching}
          />
        ) : null}

        {atletesQuery.isSuccess && atletes.length === 0 ? (
          <EmptyState
            title="Encara no hi ha atletes en aquest ranking"
            description="Quan s'hi afegeixin marques, apareixeran aquí ordenades pel millor resultat."
          />
        ) : null}

        {atletes.length > 0 ? (
          <>
            <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-surface">
              <table className="w-full min-w-[22rem] text-left text-sm">
                <caption className="sr-only">Atletes del ranking {ranking.nom}</caption>
                <TableHeader>
                  <tr>
                    <th scope="col" className="px-5 py-3">Número de soci</th>
                    <th scope="col" className="px-5 py-3">Marca</th>
                    <th scope="col" className="px-5 py-3">Data</th>
                    <th scope="col" className="px-5 py-3">Localitat</th>
                  </tr>
                </TableHeader>
                <tbody className="divide-y divide-muted">
                  {atletes.map((atleta) => (
                    <tr key={atleta.id} className="hover:bg-brand-50/60">
                      <th scope="row" className="px-5 py-4 font-semibold text-text">
                        {atleta.numeroSoci ?? '—'}
                        <span className="block text-xs font-normal text-text-secondary">
                          {buildNom(atleta) || 'Sense nom'}
                        </span>
                      </th>
                      <td className="px-5 py-4 font-semibold tabular-nums text-text">
                        {atleta.marcaFormatada}
                      </td>
                      <td className="px-5 py-4 text-text-secondary">{formatDate(atleta.dataMarca)}</td>
                      <td className="px-5 py-4 text-text-secondary">{atleta.localitatMarca || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <InfiniteListPagination
              sentinelRef={atletesQuery.sentinelRef}
              hasNextPage={atletesQuery.hasNextPage}
              isFetchingNextPage={atletesQuery.isFetchingNextPage}
              isFetchNextPageError={atletesQuery.isFetchNextPageError}
              onLoadMore={() => void atletesQuery.fetchNextPage()}
              entity="atletes"
            />
          </>
        ) : null}
      </div>
    </dialog>
  );
}
