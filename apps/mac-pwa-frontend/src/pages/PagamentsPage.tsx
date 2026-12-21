import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoriaResponseDTO,
  MePagamentResponseDTO,
  PagamentListResponseDTO,
  PaginatedPagamentsResponseDTO,
  PaginatedRemesesResponseDTO,
} from 'shared';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DeleteIconButton } from '../components/ui/DeleteIconButton';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { formatCurrency, formatDate } from '../lib/format';
import { todayInAppTimeZone } from '../lib/date';
import {
  EMPTY_PAGAMENTS_FILTERS,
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
import { PagamentsEstatSelector } from '../components/pagaments/PagamentsEstatSelector';
import { PagamentRowActions } from '../components/pagaments/PagamentRowActions';
import { PagamentRetryButton } from '../components/pagaments/PagamentRetryButton';
import { PagamentEditDialog } from '../components/pagaments/PagamentEditDialog';
import { PagamentRetornatDialog } from '../components/pagaments/PagamentRetornatDialog';
import { PagamentCreateDialog } from '../components/pagaments/PagamentCreateDialog';
import { PagamentDetails } from '../components/pagaments/PagamentDetails';
import { formatPagamentConcepte } from '../lib/pagaments';
import { PagamentStatusIcon } from '../components/pagaments/PagamentStatusIcon';
import { TableHeader } from '../components/ui/TableHeader';

// Nombre de pagaments que es demanen per pàgina.
const PAGAMENTS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const PAGAMENTS_STALE_TIME_MS = 5 * 60 * 1000;
const PAGAMENTS_GC_TIME_MS = 30 * 60 * 1000;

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
              <TableHeader>
                <tr>
                  <th scope="col" className="px-5 py-3">Concepte</th>
                  <th scope="col" className="px-5 py-3">Creat</th>
                  <th scope="col" className="px-5 py-3">Venciment</th>
                  <th scope="col" className="px-5 py-3">Import</th>
                  <th scope="col" className="px-5 py-3">Estat</th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {data.map((pagament, index) => (
                  <tr key={`${pagament.concepte}-${pagament.dataLimit}-${index}`} className="hover:bg-brand-50/60">
                    <th scope="row" className="max-w-sm break-words px-5 py-4 font-semibold text-text">
                      {formatPagamentConcepte(pagament.concepte, pagament.createdAt)}
                    </th>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{formatDate(pagament.createdAt)}</td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{formatDate(pagament.dataLimit)}</td>
                    <td className="px-5 py-4 font-semibold tabular-nums text-text">{formatCurrency(pagament.preu)}</td>
                    <td className="px-5 py-4 text-center align-middle">
                      <PagamentStatusIcon estat={pagament.estat} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.map((pagament, index) => (
              <li key={`${pagament.concepte}-${pagament.dataLimit}-${index}`} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words font-semibold text-text">
                    {formatPagamentConcepte(pagament.concepte, pagament.createdAt)}
                  </h2>
                  <PagamentStatusIcon estat={pagament.estat} />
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
  const [editId, setEditId] = useState<string | null>(null);
  const [retornatId, setRetornatId] = useState<string | null>(null);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parsePagamentsFilters(searchParams), [searchParams]);
  const activeFilterCount = countActivePagamentsFilters(filters);
  const hasFilters = hasActivePagamentsFilters(filters);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  // Els dos camps de text (nom i número de soci) tenen el seu prop retard.
  const cercaDebounced = useDebouncedValue(filters.cerca, 300);
  const numeroSociDebounced = useDebouncedValue(filters.numeroSoci, 300);
  const queryFilters = useMemo(
    () => ({ ...filters, cerca: cercaDebounced, numeroSoci: numeroSociDebounced }),
    [filters, cercaDebounced, numeroSociDebounced],
  );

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

  // Les remeses recents: serveixen per filtrar els pagaments d'una remesa i per
  // poder enllaçar-hi des de la pàgina de remeses.
  const remesesQuery = useQuery({
    queryKey: ['remeses', 'opcions', user?.id],
    queryFn: () => apiGet<PaginatedRemesesResponseDTO>('/remeses/paginated?limit=100'),
    enabled: user?.admin === true,
    staleTime: 5 * 60 * 1000,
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

  // Els pagaments que ja tenen un reintent actiu (un altre pagament apunta al seu
  // id com a original) no es poden tornar a reintentar. Només es sap dels
  // pagaments carregats: el backend ho valida de nou quan hi ha un error.
  const idsAmbReintentActiu = useMemo(
    () =>
      new Set(
        pagaments
          .map((pagament) => pagament.pagamentReintentatId)
          .filter((id): id is string => Boolean(id)),
      ),
    [pagaments],
  );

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

      const usuariLabel = pagament.usuariNumeroSoci ?? pagament.usuariEmail;
      setSuccess(
        action === 'paid'
          ? `El pagament de ${usuariLabel} s’ha marcat com a pagat.`
          : `El pagament de ${usuariLabel} s’ha marcat com a cancel·lat.`,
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

  // Reintenta el cobrament d'un pagament retornat pel banc: es crea un pagament
  // nou (amb el mateix import i mètode, i un intent incrementat), perquè el
  // mateix rebut no es pot tornar a enviar a la banca.
  async function reintentar(pagament: PagamentListResponseDTO) {
    setPendingId(pagament.id);
    setActionError(null);
    setSuccess(null);

    try {
      await apiPost<PagamentListResponseDTO>(`/pagaments/${pagament.id}/reintentar`, {
        // El reintent manté el mètode de pagament del rebut original.
        metodePagament: pagament.metodePagament,
      });

      const usuariLabel = pagament.usuariNumeroSoci ?? pagament.usuariEmail;
      setSuccess(`S’ha creat el reintent del pagament de ${usuariLabel}.`);

      // Se invalidan todas las combinaciones de filtros: el pagament nuevo puede
      // aparecer en cualquiera de ellas.
      await queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut reintentar el pagament.');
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
        const result = await apiDelete<{ deleted: number; ambRemesa: number }>('/pagaments', payload);
        setSuccess(
          result.ambRemesa > 0
            ? `S’han eliminat ${result.deleted} pagaments. ${result.ambRemesa} no s’han esborrat perquè pertanyen a una remesa.`
            : `S’han eliminat ${result.deleted} pagaments.`,
        );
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
      if (!hasSelection) {
        return (
          <p>
            No has seleccionat cap pagament. Marca les caselles dels pagaments que vulguis
            eliminar i torna-ho a provar.
          </p>
        );
      }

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

        {/* Creació i esborrat de pagaments: són les dues accions de la capçalera. */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="min-h-11 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Crea pagaments
          </button>

          <DeleteIconButton
            label={
              hasSelection
                ? `Elimina els ${selectedCount} pagaments seleccionats`
                : 'Elimina els pagaments seleccionats'
            }
            disabled={!hasSelection}
            onClick={() => setPendingAction('delete')}
          />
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

      {/* Selector principal d'estat (tots, pendent, pagat o cancel·lat) i accions
          massives sobre la selecció, a la mateixa alçada que els filtres. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PagamentsEstatSelector value={filters.estat} onChange={handleEstatChange} />

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>

      <PagamentsFilters
        filters={filters}
        categories={categoriesQuery.data ?? []}
        remeses={remesesQuery.data?.data ?? []}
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
              <TableHeader>
                <tr>
                  <th scope="col" className="w-12 px-3 py-3 text-center">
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
                  <th scope="col" className="w-36 px-5 py-3">
                    <span className="sr-only">Accions</span>
                  </th>
                  <th scope="col" className="w-14 px-3 py-3">
                    <span className="sr-only">Reintent</span>
                  </th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {pagaments.map((pagament) => (
                  <tr key={pagament.id} className="align-top hover:bg-brand-50/60">
                    <td className="w-12 px-3 py-5 align-middle text-center">
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                        checked={selectAllMatching || selectedIds.includes(pagament.id)}
                        onChange={() => toggleRow(pagament.id)}
                        aria-label={`Selecciona el pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`}
                      />
                    </td>
                    <th scope="row" className="px-5 py-5 text-left font-normal">
                      <PagamentDetails pagament={pagament} />
                    </th>
                    <td className="px-5 py-5 text-center align-middle">
                      <PagamentStatusIcon estat={pagament.estat} />
                    </td>
                    <td className="px-5 py-5 text-right align-middle">
                      <PagamentRowActions
                        pagament={pagament}
                        isPending={pendingId === pagament.id}
                        onMarkPaid={() => void updateEstat(pagament, 'paid')}
                        onMarkCanceled={() => void updateEstat(pagament, 'canceled')}
                        onEdit={() => setEditId(pagament.id)}
                        onMarkRetornat={() => setRetornatId(pagament.id)}
                      />
                    </td>
                    <td className="px-3 py-5 text-center align-middle">
                      <PagamentRetryButton
                        pagament={pagament}
                        isPending={pendingId === pagament.id}
                        hasActiveRetry={idsAmbReintentActiu.has(pagament.id)}
                        onRetry={() => void reintentar(pagament)}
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
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                    checked={selectAllMatching || selectedIds.includes(pagament.id)}
                    onChange={() => toggleRow(pagament.id)}
                    aria-label={`Selecciona el pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`}
                  />
                  <div className="min-w-0 flex-1">
                    <PagamentDetails pagament={pagament} />
                  </div>
                  <PagamentStatusIcon estat={pagament.estat} />
                </div>
                <div className="mt-3 flex items-center justify-end gap-1 border-t border-muted pt-3">
                  <PagamentRetryButton
                    pagament={pagament}
                    isPending={pendingId === pagament.id}
                    hasActiveRetry={idsAmbReintentActiu.has(pagament.id)}
                    onRetry={() => void reintentar(pagament)}
                  />
                  <PagamentRowActions
                    pagament={pagament}
                    isPending={pendingId === pagament.id}
                    onMarkPaid={() => void updateEstat(pagament, 'paid')}
                    onMarkCanceled={() => void updateEstat(pagament, 'canceled')}
                    onEdit={() => setEditId(pagament.id)}
                    onMarkRetornat={() => setRetornatId(pagament.id)}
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
          onCreated={(resumen) => {
            setIsCreateOpen(false);

            const avisos: string[] = [`S’han creat ${resumen.creats} pagaments.`];
            if (resumen.omesosJaExistents > 0) {
              avisos.push(
                `${resumen.omesosJaExistents} ${
                  resumen.omesosJaExistents === 1 ? 'pagament ja existia' : 'pagaments ja existien'
                } per al mateix període i no s’han tornat a crear.`,
              );
            }
            if (resumen.omesosSenseQuotaActiva.length > 0) {
              avisos.push(
                `No s’han facturat ${resumen.omesosSenseQuotaActiva.length} ${
                  resumen.omesosSenseQuotaActiva.length === 1 ? 'categoria' : 'categories'
                } perquè no tenen quota activa.`,
              );
            }
            setSuccess(avisos.join(' '));

            // Se invalidan todas las combinaciones de filtros: los pagaments nuevos
            // pueden aparecer en cualquiera de ellas.
            void queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
          }}
        />
      ) : null}

      {editId ? (
        <PagamentEditDialog
          pagament={pagaments.find((pagament) => pagament.id === editId) ?? pagaments[0]!}
          onClose={() => setEditId(null)}
          onSaved={(pagament) => {
            setEditId(null);
            const usuariLabel = pagament.usuariNumeroSoci ?? pagament.usuariEmail;
            setSuccess(`S’han desat els canvis del pagament de ${usuariLabel}.`);

            void queryClient.invalidateQueries({ queryKey: pagamentsBaseQueryKey });
          }}
        />
      ) : null}

      {retornatId ? (
        <PagamentRetornatDialog
          pagament={pagaments.find((pagament) => pagament.id === retornatId) ?? pagaments[0]!}
          onClose={() => setRetornatId(null)}
          onSaved={(pagament) => {
            setRetornatId(null);
            const usuariLabel = pagament.usuariNumeroSoci ?? pagament.usuariEmail;
            setSuccess(`El pagament de ${usuariLabel} s’ha marcat com a retornat.`);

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
