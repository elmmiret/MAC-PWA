import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoriaResponseDTO,
  MePagamentResponseDTO,
  PagamentListResponseDTO,
  PaginatedPagamentsResponseDTO,
} from 'shared';
import { ApiError, apiDelete, apiGet, apiPatch } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { formatCurrency, formatDate } from '../lib/format';
import { todayInAppTimeZone } from '../lib/date';
import {
  EMPTY_PAGAMENTS_FILTERS,
  ESTAT_SELECTOR_OPTIONS,
  buildPagamentsApiQuery,
  countActivePagamentsFilters,
  hasActivePagamentsFilters,
  mergePagamentsFilters,
  parsePagamentsFilters,
  toPagamentsFiltersDto,
  type EstatSelector,
  type PagamentsFiltersState,
} from '../lib/pagaments-filters';
import { PagamentsFilters } from '../components/pagaments/PagamentsFilters';
import { PagamentRowActions } from '../components/pagaments/PagamentRowActions';
import { PagamentCreateDialog } from '../components/pagaments/PagamentCreateDialog';

// Nombre de pagaments que es demanen per pàgina.
const PAGAMENTS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const PAGAMENTS_STALE_TIME_MS = 5 * 60 * 1000;
const PAGAMENTS_GC_TIME_MS = 30 * 60 * 1000;

function statusClasses(estat: string): string {
  switch (estat) {
    case 'PAGAT':
      return 'bg-green-100 text-green-800';
    case 'CANCELAT':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-amber-100 text-amber-900';
  }
}

function statusLabel(estat: string): string {
  switch (estat) {
    case 'PAGAT':
      return 'Pagat';
    case 'CANCELAT':
      return 'Cancel·lat';
    default:
      return 'Pendent';
  }
}

export function PagamentsPage() {
  const { isAdmin } = useAuth();

  // Els administradors veuen el llistat global de pagaments; la resta, els seus.
  return isAdmin ? <AdminPagaments /> : <MyPagaments />;
}

function MyPagaments() {
  const { user } = useAuth();

  const { data, isLoading, isError, isRefetching, refetch } = useQuery({
    queryKey: ['pagaments', 'me', user?.id],
    queryFn: () => apiGet<MePagamentResponseDTO[]>('/pagaments/me'),
    enabled: Boolean(user) && !user?.admin,
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Pagaments</h1>
        <p className="mt-1 text-sm text-text-secondary">Consulta els imports i les dates de venciment.</p>
      </header>

      {isLoading && <LoadingSkeleton label="Carregant els pagaments…" />}
      {isError && (
        <QueryError
          message="No s'han pogut carregar els pagaments. Comprova la connexió i torna-ho a provar."
          onRetry={() => void refetch()}
          isRetrying={isRefetching}
        />
      )}

      {data?.length === 0 && (
        <EmptyState title="No hi ha pagaments per mostrar" description="Quan hi hagi nous rebuts o quotes, apareixeran en aquesta llista." />
      )}

      {data && data.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <caption className="sr-only">Els meus pagaments</caption>
              <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                <tr>
                  <th scope="col" className="px-5 py-3">Concepte</th>
                  <th scope="col" className="px-5 py-3">Creat</th>
                  <th scope="col" className="px-5 py-3">Venciment</th>
                  <th scope="col" className="px-5 py-3">Import</th>
                  <th scope="col" className="px-5 py-3">Estat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {data.map((pagament, index) => (
                  <tr key={`${pagament.motiu}-${pagament.dataLimit}-${index}`} className="hover:bg-brand-50/60">
                    <th scope="row" className="max-w-sm break-words px-5 py-4 font-semibold text-text">{pagament.motiu}</th>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{formatDate(pagament.createdAt)}</td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{formatDate(pagament.dataLimit)}</td>
                    <td className="px-5 py-4 font-semibold tabular-nums text-text">{formatCurrency(pagament.preu)}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-semibold ${statusClasses(pagament.estat)}`}>
                        {statusLabel(pagament.estat)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.map((pagament, index) => (
              <li key={`${pagament.motiu}-${pagament.dataLimit}-${index}`} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words font-semibold text-text">{pagament.motiu}</h2>
                  <span className={`inline-flex min-h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${statusClasses(pagament.estat)}`}>
                    {statusLabel(pagament.estat)}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-muted pt-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Creat</dt>
                    <dd className="mt-1 tabular-nums text-text">{formatDate(pagament.createdAt)}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-xs font-medium text-text-secondary">Venciment</dt>
                    <dd className="mt-1 tabular-nums text-text">{formatDate(pagament.dataLimit)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Import</dt>
                    <dd className="mt-1 font-semibold tabular-nums text-text">{formatCurrency(pagament.preu)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function AdminPagaments() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  // Ids marcats explícitament i flag de «tota la llista filtrada» (per quan hi ha
  // pagaments que encara no estan carregats).
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [pendingAction, setPendingAction] = useState<'paid' | 'canceled' | 'delete' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parsePagamentsFilters(searchParams), [searchParams]);
  const activeFilterCount = countActivePagamentsFilters(filters);
  const hasFilters = hasActivePagamentsFilters(filters);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  const cercaDebounced = useDebouncedValue(filters.cerca, 300);
  const queryFilters = useMemo(() => ({ ...filters, cerca: cercaDebounced }), [filters, cercaDebounced]);

  const pagamentsQueryKey = ['pagaments', 'infinite', user?.id, queryFilters] as const;

  // Clave base de la lista: cada combinación de filtros es una entrada distinta de
  // la caché, así que hay que invalidarlas todas (no solo la que está abierta).
  const pagamentsBaseQueryKey = ['pagaments', 'infinite', user?.id] as const;

  const pagamentsQuery = useInfiniteQuery({
    queryKey: pagamentsQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedPagamentsResponseDTO>(
        `/pagaments/paginated${buildPagamentsApiQuery(queryFilters, PAGAMENTS_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: user?.admin === true,
    staleTime: PAGAMENTS_STALE_TIME_MS,
    gcTime: PAGAMENTS_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: user?.admin === true,
  });

  const pagaments = useMemo(
    () => pagamentsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pagamentsQuery.data],
  );
  const total = pagamentsQuery.data?.pages[0]?.total ?? 0;

  // Estat de la selecció: quants pagaments hi ha seleccionats i si la casella
  // de la capçalera s'ha de mostrar a mitges.
  const allLoadedSelected = pagaments.length > 0 && pagaments.every((pagament) => selectedIds.includes(pagament.id));
  const someLoadedSelected = selectedIds.length > 0 && !allLoadedSelected;
  const selectedCount = selectAllMatching ? total : selectedIds.length;
  const hasSelection = selectedCount > 0;

  // La selecció només es pot aplicar si tots els pagaments seleccionats són PENDENT
  // (el backend ho torna a validar, també quan la selecció és «tota la llista»).
  const selectionHasNotPending = useMemo(
    () => pagaments.some((pagament) => selectedIds.includes(pagament.id) && pagament.estat !== 'PENDENT'),
    [pagaments, selectedIds],
  );
  const canChangeEstat = hasSelection && !selectionHasNotPending;

  function handleFiltersChange(next: PagamentsFiltersState) {
    // La selecció es refereix al filtre anterior: en canviar-lo, es deselecciona tot.
    setSelectedIds([]);
    setSelectAllMatching(false);
    setSearchParams(mergePagamentsFilters(searchParams, next), { preventScrollReset: true });
  }

  function handleEstatChange(estat: EstatSelector) {
    handleFiltersChange({ ...filters, estat });
  }

  function handleClearFilters() {
    setSearchParams(mergePagamentsFilters(searchParams, EMPTY_PAGAMENTS_FILTERS), {
      replace: true,
      preventScrollReset: true,
    });
  }

  // Marca un pagament com a pagat o cancel·lat. El backend només ho permet si el
  // pagament està en PENDENT; si no, torna un error 400 amb el motiu.
  async function updateEstat(pagament: PagamentListResponseDTO, action: 'paid' | 'canceled') {
    setPendingId(pagament.id);
    setActionError(null);
    setSuccess(null);

    try {
      await apiPatch<{ updated: number }>(`/pagaments/${action}`, { ids: [pagament.id] });

      setSuccess(
        action === 'paid'
          ? `El pagament de ${pagament.usuariEmail} s’ha marcat com a pagat.`
          : `El pagament de ${pagament.usuariEmail} s’ha marcat com a cancel·lat.`,
      );

      // Se invalidan todas las combinaciones de filtros: el cambio de estado puede
      // alterar qué pagaments muestra cada filtro.
      await queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut actualitzar el pagament.');
    } finally {
      setPendingId(null);
    }
  }

  // Marca o desmarca un pagament. Si estava seleccionat «tot el filtre», en
  // desmarcar un fila es passa a una selecció explícita de les files carregades.
  function toggleRow(id: string) {
    if (selectAllMatching) {
      setSelectAllMatching(false);
      setSelectedIds(pagaments.filter((pagament) => pagament.id !== id).map((pagament) => pagament.id));
      return;
    }

    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
    );
  }

  // La casella de la capçalera selecciona tots els pagaments que compleixen el
  // filtre actual, encara que no estiguin carregats (per això el backend rep
  // els filtres en lloc dels ids).
  function toggleAll() {
    if (selectAllMatching || allLoadedSelected) {
      setSelectAllMatching(false);
      setSelectedIds([]);
      return;
    }

    setSelectAllMatching(true);
    setSelectedIds(pagaments.map((pagament) => pagament.id));
  }

  // Aplica l'acció massiva: per ids o, si està marcada tota la llista filtrada,
  // pel filtre actual (ho resol el servidor).
  async function confirmBulkAction() {
    if (!pendingAction) return;

    setIsSubmitting(true);
    setActionError(null);

    const payload = selectAllMatching
      ? { filtres: toPagamentsFiltersDto(queryFilters) }
      : { ids: selectedIds };

    try {
      if (pendingAction === 'delete') {
        const result = await apiDelete<{ deleted: number }>('/pagaments', payload);
        setSuccess(`S’han eliminat ${result.deleted} pagaments.`);
      } else {
        const result = await apiPatch<{ updated: number }>(`/pagaments/${pendingAction}`, payload);
        setSuccess(
          pendingAction === 'paid'
            ? `S’han marcat com a pagats ${result.updated} pagaments.`
            : `S’han marcat com a cancel·lats ${result.updated} pagaments.`,
        );
      }

      setPendingAction(null);
      setSelectedIds([]);
      setSelectAllMatching(false);

      await queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'No s’ha pogut completar l’operació.',
      );
      setPendingAction(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderBulkConfirmMessage() {
    if (!pendingAction) return null;

    const scope = selectAllMatching
      ? `Els ${selectedCount} pagaments que coincideixen amb els filtres`
      : `Els ${selectedCount} pagaments seleccionats`;

    if (pendingAction === 'delete') {
      return (
        <p>
          {scope} s’eliminaran de forma permanent. Aquesta acció no es pot desfer.
        </p>
      );
    }

    return (
      <>
        <p>
          {scope} es marcaran com a{' '}
          <strong className="text-text">{pendingAction === 'paid' ? 'pagats' : 'cancel·lats'}</strong>.
        </p>
        {selectionHasNotPending ? (
          <p className="mt-2 text-red-700">
            Hi ha pagaments seleccionats que no estan en estat PENDENT. Tots els pagaments han
            d’estar en estat PENDENT per poder-los canviar.
          </p>
        ) : (
          <p className="mt-2">
            Tots els pagaments han d’estar en estat PENDENT. Si n’hi ha algun que no, no es
            canviarà cap.
          </p>
        )}
      </>
    );
  }

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pagamentsQuery;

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

  const isLoading = pagamentsQuery.isLoading || categoriesQuery.isLoading;
  const isEmpty = pagamentsQuery.isSuccess && pagaments.length === 0;
  const errorMessage = pagamentsQuery.error instanceof ApiError
    ? pagamentsQuery.error.message
    : 'No s’han pogut carregar els pagaments. Comprova la connexió i torna-ho a provar.';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Pagaments</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {pagamentsQuery.isSuccess
              ? hasFilters
                ? `${total} pagaments coincideixen amb els filtres`
                : `${total} pagaments`
              : 'Gestiona els pagaments del club.'}
          </p>
        </div>

        {/* Accions massives sobre la selecció. */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="min-h-11 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Crea pagaments
          </button>

          {hasSelection ? (
            <span className="text-sm font-medium text-text-secondary">
              {selectedCount} seleccionats
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setPendingAction('paid')}
            disabled={!hasSelection}
            className="min-h-11 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Marca com a pagats
          </button>

          <button
            type="button"
            onClick={() => setPendingAction('canceled')}
            disabled={!hasSelection}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Marca com a cancel·lats
          </button>

          <button
            type="button"
            onClick={() => setPendingAction('delete')}
            disabled={!hasSelection}
            className="min-h-11 rounded-xl border border-red-300 bg-surface px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Elimina
          </button>
        </div>
      </header>

      {success ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900"
        >
          <span className="min-w-0 flex-1">{success}</span>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label="Tanca el missatge"
            className="min-h-11 min-w-11 rounded-lg text-xl leading-none text-green-800 transition-colors hover:bg-green-100"
          >
            ×
          </button>
        </div>
      ) : null}

      {actionError ? (
        <QueryError message={actionError} onRetry={() => setActionError(null)} />
      ) : null}

      {/* Selector principal d'estat: tots, pendent, pagat o cancel·lat. */}
      <div
        role="group"
        aria-label="Filtre per estat dels pagaments"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-100 bg-surface p-1"
      >
        {ESTAT_SELECTOR_OPTIONS.map((option) => {
          const isSelected = filters.estat === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleEstatChange(option.value)}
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

      <PagamentsFilters
        filters={filters}
        categories={categoriesQuery.data ?? []}
        today={todayInAppTimeZone()}
        activeCount={activeFilterCount}
        onFiltersChange={handleFiltersChange}
        onClear={handleClearFilters}
      />

      {isLoading ? <LoadingSkeleton rows={5} label="Carregant els pagaments…" /> : null}

      {pagamentsQuery.isError ? (
        <QueryError
          message={errorMessage}
          onRetry={() => void pagamentsQuery.refetch()}
          isRetrying={pagamentsQuery.isRefetching}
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
              title="Cap pagament coincideix amb els filtres"
              description="Prova a canviar o netejar els filtres per veure altres pagaments del club."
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
          <EmptyState title="No hi ha pagaments per mostrar" description="Els pagaments s’afegiran aquí quan es generin per a les categories del club." />
        )
      ) : null}

      {pagaments.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">Pagaments del club</caption>
              <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                <tr>
                  <th scope="col" className="w-12 px-3 py-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={selectAllMatching || allLoadedSelected}
                      ref={(node) => {
                        if (node) node.indeterminate = someLoadedSelected;
                      }}
                      onChange={toggleAll}
                      aria-label="Selecciona tots els pagaments"
                    />
                  </th>
                  <th scope="col" className="px-5 py-3">Pagament</th>
                  <th scope="col" className="px-5 py-3 text-center">Estat</th>
                  <th scope="col" className="w-28 px-5 py-3">
                    <span className="sr-only">Accions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {pagaments.map((pagament) => (
                  <tr key={pagament.id} className="hover:bg-brand-50/60">
                    <td className="w-12 px-3 py-4">
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                        checked={selectAllMatching || selectedIds.includes(pagament.id)}
                        onChange={() => toggleRow(pagament.id)}
                        aria-label={`Selecciona el pagament de ${pagament.usuariEmail}`}
                      />
                    </td>
                    <th scope="row" className="px-5 py-4 text-left font-normal">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="break-words font-semibold text-text">{pagament.usuariEmail}</span>
                          <span className="break-words text-text-secondary">· {pagament.quotaConfigNom}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                          <span className="font-semibold tabular-nums text-text">{formatCurrency(pagament.preu)}</span>
                          <span className="tabular-nums">
                            Data de pagament: {pagament.dataPagament ? formatDate(pagament.dataPagament) : '—'}
                          </span>
                          <span className="tabular-nums">Venciment: {formatDate(pagament.dataLimit)}</span>
                        </div>
                        <p className="mt-1 break-words text-xs text-text-secondary">{pagament.motiu}</p>
                      </div>
                    </th>
                    <td className="px-5 py-4 text-center">
                      <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-semibold ${statusClasses(pagament.estat)}`}>
                        {statusLabel(pagament.estat)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <PagamentRowActions
                        pagament={pagament}
                        isPending={pendingId === pagament.id}
                        onMarkPaid={() => void updateEstat(pagament, 'paid')}
                        onMarkCanceled={() => void updateEstat(pagament, 'canceled')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {pagaments.map((pagament) => (
              <li key={pagament.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                    checked={selectAllMatching || selectedIds.includes(pagament.id)}
                    onChange={() => toggleRow(pagament.id)}
                    aria-label={`Selecciona el pagament de ${pagament.usuariEmail}`}
                  />
                  <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-text">{pagament.usuariEmail}</p>
                      <p className="mt-0.5 break-words text-sm text-text-secondary">{pagament.quotaConfigNom}</p>
                    </div>
                    <span className={`inline-flex min-h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${statusClasses(pagament.estat)}`}>
                      {statusLabel(pagament.estat)}
                    </span>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-muted pt-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Import</dt>
                    <dd className="mt-1 font-semibold tabular-nums text-text">{formatCurrency(pagament.preu)}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-xs font-medium text-text-secondary">Data de pagament</dt>
                    <dd className="mt-1 tabular-nums text-text">
                      {pagament.dataPagament ? formatDate(pagament.dataPagament) : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Venciment</dt>
                    <dd className="mt-1 tabular-nums text-text">{formatDate(pagament.dataLimit)}</dd>
                  </div>
                </dl>
                <p className="mt-3 break-words text-xs text-text-secondary">{pagament.motiu}</p>
                <div className="mt-3 flex justify-end border-t border-muted pt-3">
                  <PagamentRowActions
                    pagament={pagament}
                    isPending={pendingId === pagament.id}
                    onMarkPaid={() => void updateEstat(pagament, 'paid')}
                    onMarkCanceled={() => void updateEstat(pagament, 'canceled')}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-3">
            {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

            <p role="status" aria-live="polite" className="sr-only">
              {isFetchingNextPage ? 'S’estan carregant més pagaments…' : ''}
            </p>

            {isFetchingNextPage ? (
              <LoadingSkeleton rows={2} label="Carregant més pagaments…" />
            ) : null}

            {pagamentsQuery.isFetchNextPageError ? (
              <QueryError
                message="No s’han pogut carregar més pagaments. Torna-ho a provar per continuar la llista."
                onRetry={() => void fetchNextPage()}
                isRetrying={isFetchingNextPage}
              />
            ) : null}

            {hasNextPage && !pagamentsQuery.isFetchNextPageError ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
              >
                {isFetchingNextPage ? 'Carregant…' : 'Carrega més pagaments'}
              </button>
            ) : null}

            {!hasNextPage ? (
              <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
            ) : null}
          </div>
        </>
      ) : null}

      {isCreateOpen ? (
        <PagamentCreateDialog
          categories={categoriesQuery.data ?? []}
          onClose={() => setIsCreateOpen(false)}
          onCreated={(created) => {
            setIsCreateOpen(false);
            setSuccess(`S’han creat ${created} pagaments.`);
            // Se invalidan todas las combinaciones de filtros: los pagaments nuevos
            // pueden aparecer en cualquiera de ellas.
            void queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
          }}
        />
      ) : null}

      {pendingAction ? (
        <ConfirmDialog
          title={
            pendingAction === 'delete'
              ? 'Eliminar els pagaments seleccionats'
              : pendingAction === 'paid'
                ? 'Marcar com a pagats'
                : 'Marcar com a cancel·lats'
          }
          message={renderBulkConfirmMessage()}
          confirmLabel={
            pendingAction === 'delete'
              ? 'Elimina'
              : pendingAction === 'paid'
                ? 'Marca com a pagats'
                : 'Marca com a cancel·lats'
          }
          isPending={isSubmitting}
          confirmDisabled={pendingAction === 'delete' ? !hasSelection : !canChangeEstat}
          destructive={pendingAction === 'delete'}
          onConfirm={() => void confirmBulkAction()}
          onCancel={() => setPendingAction(null)}
        />
      ) : null}
    </div>
  );
}
