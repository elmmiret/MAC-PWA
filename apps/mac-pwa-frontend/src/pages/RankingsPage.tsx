import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { CategoriaResponseDTO, ProvaResponseDTO, RankingListResponseDTO } from 'shared';
import { ApiError, apiDelete, apiGet } from '../lib/api';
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
import { RankingDialog } from '../components/rankings/RankingDialog';
import { ProvesDialog } from '../components/rankings/ProvesDialog';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EditIconButton } from '../components/ui/EditIconButton';
import { AtletesIconButton } from '../components/ui/AtletesIconButton';
import { DeleteIconButton } from '../components/ui/DeleteIconButton';
import { invalidateRankingsDependents } from '../lib/queryClient';

export function RankingsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedRanking, setSelectedRanking] = useState<RankingListResponseDTO | null>(null);
  // Diàlegs d'administració: el mode del diàleg de ranking i el de les proves.
  const [rankingDialog, setRankingDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; ranking: RankingListResponseDTO } | null
  >(null);
  const [isProvesOpen, setIsProvesOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RankingListResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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

  // Les proves només les pot llistar l'administrador.
  const probesQuery = useQuery({
    queryKey: ['provas', 'all'],
    queryFn: () => apiGet<ProvaResponseDTO[]>('/provas'),
    enabled: user?.admin === true,
  });

  const rankings = rankingsQuery.items;
  const total = rankingsQuery.total;

  function handleFiltersChange(next: RankingsFiltersState) {
    setSearchParams(mergeRankingsFilters(searchParams, next), { preventScrollReset: true });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Rankings</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {rankingsQuery.isSuccess
              ? hasFilters
                ? `${total} rankings coincideixen amb els filtres`
                : `${total} rankings`
              : 'Consulta les classificacions del club.'}
          </p>
        </div>

        {user?.admin === true ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsProvesOpen(true)}
              className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              Proves
            </button>
            <button
              type="button"
              onClick={() => setRankingDialog({ mode: 'create' })}
              className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              Nou ranking
            </button>
          </div>
        ) : null}
      </header>

      {actionMessage ? (
        <p role="status" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900">
          {actionMessage}
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
          {actionError}
        </p>
      ) : null}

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
                  {user?.admin === true ? (
                    <th scope="col" className="px-2 py-3"><span className="sr-only">Edita el ranking</span></th>
                  ) : null}
                  <th scope="col" className="px-2 py-3"><span className="sr-only">Veure els atletes</span></th>
                  <th scope="col" className="px-5 py-3">Ranking</th>
                  <th scope="col" className="px-5 py-3">Categoria</th>
                  <th scope="col" className="px-5 py-3">Prova</th>
                  <th scope="col" className="px-5 py-3">Tipus</th>
                  <th scope="col" className="px-5 py-3">Sexe</th>
                  <th scope="col" className="px-5 py-3 text-center">Atletes</th>
                  {user?.admin === true ? (
                    <th scope="col" className="px-5 py-3"><span className="sr-only">Esborra el ranking</span></th>
                  ) : null}
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {rankings.map((ranking) => (
                  <tr key={ranking.id} className="hover:bg-brand-50/60">
                    {user?.admin === true ? (
                      <td className="px-2 py-4">
                        <EditIconButton
                          label={`Edita el ranking ${ranking.nom}`}
                          onClick={() => setRankingDialog({ mode: 'edit', ranking })}
                        />
                      </td>
                    ) : null}
                    <td className="px-2 py-4">
                      <AtletesIconButton
                        label={`Veure els atletes del ranking ${ranking.nom}`}
                        onClick={() => setSelectedRanking(ranking)}
                      />
                    </td>
                    <th scope="row" className="max-w-xs px-5 py-4 text-left font-semibold text-text">
                      {ranking.nom}
                    </th>
                    <td className="px-5 py-4 text-text-secondary">{ranking.categoriaTipus}</td>
                    <td className="px-5 py-4 text-text-secondary">{ranking.provaNom}</td>
                    <td className="px-5 py-4 text-text-secondary">
                      {PROVA_TIPUS_LABELS[ranking.tipus as ProvaTipus] ?? ranking.tipus}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {RANKING_SEXE_LABELS[ranking.sexe as 'M' | 'F'] ?? ranking.sexe}
                    </td>
                    <td className="px-5 py-4 text-center tabular-nums text-text">{ranking.numAtletes}</td>
                    {user?.admin === true ? (
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <DeleteIconButton
                            label={`Esborra el ranking ${ranking.nom}`}
                            onClick={() => setPendingDelete(ranking)}
                          />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 xl:hidden">
            {rankings.map((ranking) => (
              <li key={ranking.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <h2 className="break-words font-semibold text-text">{ranking.nom}</h2>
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
                <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
                  {user?.admin === true ? (
                    <EditIconButton
                      label={`Edita el ranking ${ranking.nom}`}
                      onClick={() => setRankingDialog({ mode: 'edit', ranking })}
                    />
                  ) : null}
                  <AtletesIconButton
                    label={`Veure els atletes del ranking ${ranking.nom}`}
                    onClick={() => setSelectedRanking(ranking)}
                  />
                  {user?.admin === true ? (
                    <DeleteIconButton
                      label={`Esborra el ranking ${ranking.nom}`}
                      onClick={() => setPendingDelete(ranking)}
                    />
                  ) : null}
                </div>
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
        <RankingAtletesDialog
          ranking={selectedRanking}
          isAdmin={user?.admin === true}
          onClose={() => setSelectedRanking(null)}
          onChanged={(message) => setActionMessage(message)}
        />
      ) : null}

      {rankingDialog ? (
        <RankingDialog
          mode={rankingDialog.mode}
          ranking={rankingDialog.mode === 'edit' ? rankingDialog.ranking : undefined}
          categories={categoriesQuery.data ?? []}
          probes={probesQuery.data ?? []}
          onClose={() => setRankingDialog(null)}
          onSaved={(message) => {
            setRankingDialog(null);
            setActionMessage(message);
            void invalidateRankingsDependents();
          }}
        />
      ) : null}

      {isProvesOpen ? (
        <ProvesDialog
          onClose={() => setIsProvesOpen(false)}
          onChanged={(message) => {
            setActionMessage(message);
            void invalidateRankingsDependents();
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Esborra el ranking"
          message={
            <>
              <p>
                Vols esborrar el ranking{' '}
                <strong className="text-text">{pendingDelete.nom}</strong>?
              </p>
              <p className="mt-2">
                S&apos;esborraran també les {pendingDelete.numAtletes} marques dels seus atletes. L&apos;operació no
                es pot desfer.
              </p>
              {actionError ? (
                <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
                  {actionError}
                </p>
              ) : null}
            </>
          }
          confirmLabel="Esborra el ranking"
          isPending={isDeleting}
          onConfirm={() => {
            setIsDeleting(true);
            setActionError(null);
            void apiDelete(`/rankings/${pendingDelete.id}`)
              .then(async () => {
                setPendingDelete(null);
                setActionMessage(`S’ha esborrat el ranking «${pendingDelete.nom}».`);
                await invalidateRankingsDependents();
              })
              .catch((reason) => {
                setActionError(
                  reason instanceof ApiError ? reason.message : 'No s’ha pogut esborrar el ranking.',
                );
              })
              .finally(() => setIsDeleting(false));
          }}
          onCancel={() => {
            setPendingDelete(null);
            setActionError(null);
          }}
        />
      ) : null}
    </div>
  );
}
