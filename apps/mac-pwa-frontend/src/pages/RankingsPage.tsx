import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { CategoriaResponseDTO, RankingListResponseDTO } from 'shared';
import { apiGet } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { PAGE_SIZE, useInfiniteList } from '../hooks/useInfiniteList';
import {
  EMPTY_RANKINGS_FILTERS,
  PROVA_TIPUS_LABELS,
  RANKING_SEXE_LABELS,
  buildRankingsApiQuery,
  countActiveRankingsFilters,
  hasActiveRankingsFilters,
  mergeRankingsFilters,
  parseRankingsFilters,
  type ProvaTipus,
  type RankingsFiltersState,
} from '../lib/rankings-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { TableHeader } from '../components/ui/TableHeader';
import { InfiniteListPagination } from '../components/ui/InfiniteListPagination';
import { RankingsFilters } from '../components/rankings/RankingsFilters';
import { RankingAtletesDialog } from '../components/rankings/RankingAtletesDialog';

export function RankingsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedRanking, setSelectedRanking] = useState<RankingListResponseDTO | null>(null);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseRankingsFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveRankingsFilters(filters);
  const hasFilters = hasActiveRankingsFilters(filters);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  const nomInput = filters.nom;
  const nomDebounced = useDebouncedValue(nomInput, 300);
  const queryFilters = useMemo(() => ({ ...filters, nom: nomDebounced }), [filters, nomDebounced]);

  const rankingsQuery = useInfiniteList<RankingListResponseDTO>({
    queryKey: ['rankings', 'infinite', user?.id, queryFilters],
    endpoint: '/rankings/paginated',
    params: buildRankingsApiQuery(queryFilters, PAGE_SIZE),
    enabled: Boolean(user),
  });

  // Les categories només les pot llistar l'administrador: l'endpoint és
  // d'administració, i el selector de categoria només se li mostra a ell.
  const categoriesQuery = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: user?.admin === true,
  });

  const rankings = rankingsQuery.items;
  const total = rankingsQuery.total;

  function handleFiltersChange(next: RankingsFiltersState) {
    setSearchParams(mergeRankingsFilters(searchParams, next), { preventScrollReset: true });
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Rankings</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {rankingsQuery.isSuccess
            ? hasFilters
              ? `${total} rankings coincideixen amb els filtres`
              : `${total} rankings`
            : 'Consulta les classificacions del club.'}
        </p>
        <p className="mt-1 text-sm text-text-secondary">
          Toca un ranking per veure&apos;n els atletes.
        </p>
      </header>

      <RankingsFilters
        filters={filters}
        nomInput={nomInput}
        categories={categoriesQuery.data ?? []}
        showCategoria={user?.admin === true}
        activeCount={activeFilterCount}
        onNomInputChange={(nom) => handleFiltersChange({ ...filters, nom })}
        onFiltersChange={handleFiltersChange}
        onClear={() => setSearchParams(mergeRankingsFilters(searchParams, EMPTY_RANKINGS_FILTERS), { preventScrollReset: true })}
      />

      {rankingsQuery.isLoading ? <LoadingSkeleton rows={5} label="Carregant els rankings…" /> : null}

      {rankingsQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar els rankings. Comprova la connexió i torna-ho a provar."
          onRetry={() => void rankingsQuery.refetch()}
          isRetrying={rankingsQuery.isRefetching}
        />
      ) : null}

      {rankingsQuery.isSuccess && rankings.length === 0 ? (
        <EmptyState
          title="Encara no hi ha rankings"
          description="Quan es publiquin classificacions, les trobaràs aquí."
        />
      ) : null}

      {rankings.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">Rankings del club</caption>
              <TableHeader>
                <tr>
                  <th scope="col" className="px-5 py-3">Ranking</th>
                  <th scope="col" className="px-5 py-3">Categoria</th>
                  <th scope="col" className="px-5 py-3">Prova</th>
                  <th scope="col" className="px-5 py-3">Tipus</th>
                  <th scope="col" className="px-5 py-3">Sexe</th>
                  <th scope="col" className="px-5 py-3 text-right">Atletes</th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {rankings.map((ranking) => (
                  <tr key={ranking.id} className="hover:bg-brand-50/60">
                    <th scope="row" className="max-w-xs px-5 py-4 text-left font-semibold text-text">
                      <button
                        type="button"
                        onClick={() => setSelectedRanking(ranking)}
                        className="min-h-11 text-left font-semibold text-text underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        {ranking.nom}
                      </button>
                    </th>
                    <td className="px-5 py-4 text-text-secondary">{ranking.categoriaTipus}</td>
                    <td className="px-5 py-4 text-text-secondary">{ranking.provaNom}</td>
                    <td className="px-5 py-4 text-text-secondary">
                      {PROVA_TIPUS_LABELS[ranking.tipus as ProvaTipus] ?? ranking.tipus}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {RANKING_SEXE_LABELS[ranking.sexe as 'M' | 'F'] ?? ranking.sexe}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-text">{ranking.numAtletes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 xl:hidden">
            {rankings.map((ranking) => (
              <li key={ranking.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <button
                  type="button"
                  onClick={() => setSelectedRanking(ranking)}
                  className="min-h-11 w-full text-left font-semibold text-text underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-accent-500"
                >
                  {ranking.nom}
                </button>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Categoria</dt>
                    <dd className="mt-1 text-text">{ranking.categoriaTipus}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Sexe</dt>
                    <dd className="mt-1 text-text">
                      {RANKING_SEXE_LABELS[ranking.sexe as 'M' | 'F'] ?? ranking.sexe}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-text-secondary">Prova</dt>
                    <dd className="mt-1 text-text">
                      {ranking.provaNom} · {PROVA_TIPUS_LABELS[ranking.tipus as ProvaTipus] ?? ranking.tipus}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-text-secondary">Atletes</dt>
                    <dd className="mt-1 text-text">{ranking.numAtletes}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>

          <InfiniteListPagination
            sentinelRef={rankingsQuery.sentinelRef}
            hasNextPage={rankingsQuery.hasNextPage}
            isFetchingNextPage={rankingsQuery.isFetchingNextPage}
            isFetchNextPageError={rankingsQuery.isFetchNextPageError}
            onLoadMore={() => void rankingsQuery.fetchNextPage()}
            entity="rankings"
          />
        </>
      ) : null}

      {selectedRanking ? (
        <RankingAtletesDialog ranking={selectedRanking} onClose={() => setSelectedRanking(null)} />
      ) : null}
    </div>
  );
}
