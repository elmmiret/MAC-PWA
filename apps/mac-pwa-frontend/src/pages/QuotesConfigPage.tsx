import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { CategoriaResponseDTO, PaginatedQuotaConfigsResponseDTO } from 'shared';
import { ApiError, apiGet } from '../lib/api';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { formatCurrency } from '../lib/format';
import { useAuth } from '../hooks/useAuth';
import {
  ACTIVA_FILTERS,
  EMPTY_QUOTA_CONFIG_FILTERS,
  buildQuotaConfigsApiQuery,
  countActiveQuotaConfigFilters,
  mergeQuotaConfigFilters,
  parseQuotaConfigFilters,
  type ActivaFilter,
  type QuotaConfigFiltersState,
} from '../lib/quota-config-filters';
import { QuotaConfigsFilters } from '../components/quotaConfigs/QuotaConfigsFilters';

// Nombre de quotes que es demanen per pàgina.
const QUOTA_CONFIGS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const QUOTA_CONFIGS_STALE_TIME_MS = 5 * 60 * 1000;
const QUOTA_CONFIGS_GC_TIME_MS = 30 * 60 * 1000;

export function QuotesConfigPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseQuotaConfigFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveQuotaConfigFilters(filters);

  const quotaConfigsQueryKey = ['quotaConfigs', 'infinite', user?.id, filters] as const;

  const quotaConfigsQuery = useInfiniteQuery({
    queryKey: quotaConfigsQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedQuotaConfigsResponseDTO>(
        `/quotaConfigs/paginated${buildQuotaConfigsApiQuery(filters, QUOTA_CONFIGS_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(user),
    staleTime: QUOTA_CONFIGS_STALE_TIME_MS,
    gcTime: QUOTA_CONFIGS_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: Boolean(user),
  });

  const quotaConfigs = useMemo(
    () => quotaConfigsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [quotaConfigsQuery.data],
  );
  const total = quotaConfigsQuery.data?.pages[0]?.total ?? 0;

  function handleFiltersChange(next: QuotaConfigFiltersState) {
    setSearchParams(mergeQuotaConfigFilters(searchParams, next), { preventScrollReset: true });
  }

  function handleActivaChange(activa: ActivaFilter) {
    handleFiltersChange({ ...filters, activa });
  }

  function handleClearFilters() {
    setSearchParams(mergeQuotaConfigFilters(searchParams, EMPTY_QUOTA_CONFIG_FILTERS), {
      replace: true,
      preventScrollReset: true,
    });
  }

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = quotaConfigsQuery;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '300px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const isLoading = quotaConfigsQuery.isLoading || categoriesQuery.isLoading;
  const isEmpty = quotaConfigsQuery.isSuccess && quotaConfigs.length === 0;
  const hasFilters = activeFilterCount > 0;
  const errorMessage = quotaConfigsQuery.error instanceof ApiError
    ? quotaConfigsQuery.error.message
    : 'No s’ha pogut carregar la configuració de quotes. Comprova la connexió i torna-ho a provar.';

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Configuració de quotes</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {quotaConfigsQuery.isSuccess
            ? hasFilters
              ? `${total} quotes coincideixen amb els filtres`
              : `${total} quotes configurades`
            : 'Consulta imports, temporades i estat de cada quota.'}
        </p>
      </header>

      {/* Selector d'estat: actives, inactives o totes. */}
      <div
        role="group"
        aria-label="Filtre per estat de les quotes"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-100 bg-surface p-1"
      >
        {ACTIVA_FILTERS.map((option) => {
          const isSelected = filters.activa === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleActivaChange(option.value)}
              aria-pressed={isSelected}
              className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 ${
                isSelected
                  ? 'bg-brand-500 text-white'
                  : 'text-brand-700 hover:bg-brand-50'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <QuotaConfigsFilters
        filters={filters}
        categories={categoriesQuery.data ?? []}
        activeCount={activeFilterCount}
        onFiltersChange={handleFiltersChange}
        onClear={handleClearFilters}
      />

      {isLoading ? <LoadingSkeleton label="Carregant la configuració de quotes…" /> : null}

      {quotaConfigsQuery.isError ? (
        <QueryError
          message={errorMessage}
          onRetry={() => void quotaConfigsQuery.refetch()}
          isRetrying={quotaConfigsQuery.isRefetching}
        />
      ) : null}

      {categoriesQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar les categories, així que no es podrà filtrar per categoria."
          onRetry={() => void categoriesQuery.refetch()}
          isRetrying={categoriesQuery.isRefetching}
        />
      ) : null}

      {isEmpty ? (
        hasFilters ? (
          <div className="space-y-4">
            <EmptyState
              title="Cap quote coincideix amb els filtres"
              description="Prova a canviar o netejar els filtres per veure altres quotes configurades."
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
              >
                Neteja els filtres
              </button>
            </div>
          </div>
        ) : (
          <EmptyState title="No hi ha quotes configurades" description="Les quotes s’afegiran aquí quan estiguin configurades per al club." />
        )
      ) : null}

      {quotaConfigs.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <caption className="sr-only">Configuració de quotes</caption>
              <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                <tr>
                  <th scope="col" className="px-5 py-3">Quota</th>
                  <th scope="col" className="px-5 py-3">Tipus</th>
                  <th scope="col" className="px-5 py-3">Import</th>
                  <th scope="col" className="px-5 py-3">Temporades</th>
                  <th scope="col" className="px-5 py-3">Estat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {quotaConfigs.map((quota) => (
                  <tr key={quota.id} className="hover:bg-brand-50/60">
                    <th scope="row" className="max-w-sm break-words px-5 py-4 font-semibold text-text">{quota.nom}</th>
                    <td className="px-5 py-4 text-text-secondary">{quota.tipus}</td>
                    <td className="px-5 py-4 font-semibold tabular-nums text-text">{formatCurrency(quota.preuBase)}</td>
                    <td className="max-w-xs break-words px-5 py-4 text-text-secondary">{quota.temporadesAplicada.join(', ') || '—'}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-semibold ${quota.activa ? 'bg-green-100 text-green-800' : 'bg-muted text-text-secondary'}`}>
                        {quota.activa ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {quotaConfigs.map((quota) => (
              <li key={quota.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold text-text">{quota.nom}</h2>
                    <p className="mt-1 text-sm text-text-secondary">{quota.tipus}</p>
                  </div>
                  <span className={`inline-flex min-h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${quota.activa ? 'bg-green-100 text-green-800' : 'bg-muted text-text-secondary'}`}>
                    {quota.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-muted pt-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Import</dt>
                    <dd className="mt-1 font-semibold tabular-nums text-text">{formatCurrency(quota.preuBase)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Temporades</dt>
                    <dd className="mt-1 break-words text-text">{quota.temporadesAplicada.join(', ') || '—'}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>

          <div className="space-y-3">
            {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

            <p role="status" aria-live="polite" className="sr-only">
              {isFetchingNextPage ? 'S’estan carregant més quotes…' : ''}
            </p>

            {isFetchingNextPage ? (
              <LoadingSkeleton rows={2} label="Carregant més quotes…" />
            ) : null}

            {quotaConfigsQuery.isFetchNextPageError ? (
              <QueryError
                message="No s’han pogut carregar més quotes. Torna-ho a provar per continuar la llista."
                onRetry={() => void fetchNextPage()}
                isRetrying={isFetchingNextPage}
              />
            ) : null}

            {hasNextPage && !quotaConfigsQuery.isFetchNextPageError ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
              >
                {isFetchingNextPage ? 'Carregant…' : 'Carrega més quotes'}
              </button>
            ) : null}

            {!hasNextPage ? (
              <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
