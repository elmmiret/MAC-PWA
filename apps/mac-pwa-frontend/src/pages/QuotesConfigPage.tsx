import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CategoriaResponseDTO, PaginatedQuotaConfigsResponseDTO, QuotaConfigResponseDTO } from 'shared';
import { ApiError, apiDelete, apiGet, apiPatch } from '../lib/api';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DeleteIconButton } from '../components/ui/DeleteIconButton';
import { EditIconButton } from '../components/ui/EditIconButton';
import { ToggleSwitch } from '../components/ui/ToggleSwitch';
import { formatCurrency } from '../lib/format';
import { useAuth } from '../hooks/useAuth';
import {
  ACTIVA_FILTERS,
  EMPTY_QUOTA_CONFIG_FILTERS,
  QUOTA_TIPUS_LABELS,
  buildQuotaConfigsApiQuery,
  countActiveQuotaConfigFilters,
  mergeQuotaConfigFilters,
  parseQuotaConfigFilters,
  type ActivaFilter,
  type QuotaConfigFiltersState,
} from '../lib/quota-config-filters';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { QuotaConfigsFilters } from '../components/quotaConfigs/QuotaConfigsFilters';
import { QuotaConfigDialog } from '../components/quotaConfigs/QuotaConfigDialog';
import { QuotaConfigEditDialog } from '../components/quotaConfigs/QuotaConfigEditDialog';
import { TableHeader } from '../components/ui/TableHeader';

// Nombre de quotes que es demanen per pàgina.
const QUOTA_CONFIGS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const QUOTA_CONFIGS_STALE_TIME_MS = 5 * 60 * 1000;
const QUOTA_CONFIGS_GC_TIME_MS = 30 * 60 * 1000;

type ToggleAction = 'activate' | 'deactivate';

// Avís de l'acció feta, amb una acció opcional (per exemple, canviar el filtre
// per veure les quotes que el filtre actiu amaga).
interface SuccessNotice {
  message: string;
  action?: 'show-inactives';
}

interface PendingToggle {
  quota: QuotaConfigResponseDTO;
  action: ToggleAction;
}

// Cos del missatge d'error del backend quan una quota té pagaments: el backend
// respon amb HTTP 409 i la llista d'ids de les quotes que no es poden esborrar.
interface DeleteConflict {
  quotaConfigIds: string[];
}

function getTipusLabel(tipus: string): string {
  return QUOTA_TIPUS_LABELS[tipus as keyof typeof QUOTA_TIPUS_LABELS] ?? tipus;
}

export function QuotesConfigPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pendingToggle, setPendingToggle] = useState<PendingToggle | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [success, setSuccess] = useState<SuccessNotice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingQuota, setEditingQuota] = useState<QuotaConfigResponseDTO | null>(null);
  // Ids de les quotes seleccionades per esborrar. L'endpoint d'esborrat només
  // accepta ids, així que no hi ha mode «totes les que coincideixin».
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseQuotaConfigFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveQuotaConfigFilters(filters);

  // El nom s'envia al backend amb retard per no fer una petició per cada tecla.
  const nomDebounced = useDebouncedValue(filters.nom, 300);
  const queryFilters = useMemo(() => ({ ...filters, nom: nomDebounced }), [filters, nomDebounced]);

  const quotaConfigsQueryKey = ['quotaConfigs', 'infinite', user?.id, queryFilters] as const;

  // Clave base de la lista: cada combinación de filtros es una entrada distinta de
  // la caché, así que hay que invalidarlas todas (no solo la que está abierta).
  const quotaConfigsBaseQueryKey = ['quotaConfigs', 'infinite', user?.id] as const;

  const quotaConfigsQuery = useInfiniteQuery({
    queryKey: quotaConfigsQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedQuotaConfigsResponseDTO>(
        `/quotaConfigs/paginated${buildQuotaConfigsApiQuery(queryFilters, QUOTA_CONFIGS_PAGE_SIZE)}` +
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

  // Estat de la selecció: quantes quotes hi ha seleccionades i si la casella
  // de la capçalera s'ha de mostrar a mitges.
  const allLoadedSelected = quotaConfigs.length > 0 && quotaConfigs.every((quota) => selectedIds.includes(quota.id));
  const someLoadedSelected = selectedIds.length > 0 && !allLoadedSelected;
  const hasSelection = selectedIds.length > 0;

  // Quotes seleccionades (amb les dades que ja tenim carregades).
  const selectedQuotas = useMemo(
    () => quotaConfigs.filter((quota) => selectedIds.includes(quota.id)),
    [quotaConfigs, selectedIds],
  );

  // Quotes seleccionades que tenen pagaments: no es poden esborrar.
  const selectedAmbPagaments = useMemo(
    () => selectedQuotas.filter((quota) => quota.numPagaments > 0),
    [selectedQuotas],
  );

  function handleFiltersChange(next: QuotaConfigFiltersState) {
    // La selecció es refereix al filtre anterior: en canviar-lo, es deselecciona tot.
    setSelectedIds([]);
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

  function handleCreated(quota: QuotaConfigResponseDTO) {
    setIsCreateOpen(false);

    // La quota es crea desactivada: amb el filtre «Actives» no apareix a la llista.
    const isHiddenByFilter = filters.activa === 'actives';

    setSuccess({
      message: isHiddenByFilter
        ? `La quota «${quota.nom}» s’ha creat, però està desactivada i el filtre «Actives» no la mostra.`
        : `La quota «${quota.nom}» s’ha creat, però queda desactivada. Activa-la amb l’interruptor de la columna «Activació».`,
      action: isHiddenByFilter ? 'show-inactives' : undefined,
    });

    // Se invalidan todas las combinaciones de filtros: la quota nueva no tiene por qué
    // coincidir con el filtro abierto, y las combinaciones ya visitadas guardan datos
    // viejos en caché (staleTime) que si no, no se volverían a pedir.
    void queryClient.invalidateQueries({ queryKey: quotaConfigsBaseQueryKey });
  }

  function handleQuotaUpdated(quota: QuotaConfigResponseDTO) {
    setSuccess({ message: `La quota «${quota.nom}» s’ha actualitzat.` });

    // La llista es torna a demanar perquè el nom i les temporades canvien el contingut.
    void queryClient.invalidateQueries({ queryKey: quotaConfigsBaseQueryKey });

    // Els pagaments mostren el nom de la quota: si canvia de nom, la llista de
    // pagaments ha de mostrar el nou (també el detall d'un rebut).
    void queryClient.invalidateQueries({ queryKey: ['pagaments'], refetchType: 'all' });
  }

  function handleShowInactives() {
    handleFiltersChange({ ...filters, activa: 'inactives' });
    setSuccess(null);
  }

  // Marca o desmarca una quota de la selecció.
  function toggleRow(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
    );
  }

  // La casella de la capçalera selecciona o deselecciona totes les quotes
  // carregades.
  function toggleAll() {
    if (allLoadedSelected) {
      setSelectedIds([]);
      return;
    }

    setSelectedIds(quotaConfigs.map((quota) => quota.id));
  }

  // Esborra les quotes seleccionades. El backend rebutja totes les quotes del
  // grup si en té alguna amb pagaments (HTTP 409), de manera que no se'n
  // esborra cap.
  async function confirmDelete() {
    if (selectedIds.length === 0) return;

    setIsDeleting(true);
    setActionError(null);

    try {
      await apiDelete<void>('/quotaConfigs/delete', { ids: selectedIds });

      setPendingDelete(false);
      setSelectedIds([]);
      setSuccess({
        message:
          selectedIds.length === 1
            ? 'S’ha eliminat la quota seleccionada.'
            : `S’han eliminat ${selectedIds.length} quotes.`,
      });

      // La llista es torna a demanar perquè les quotes esborrades ja no hi
      // són. S'invaliden totes les combinacions de filtres.
      await queryClient.invalidateQueries({ queryKey: quotaConfigsBaseQueryKey });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const body = error.body as DeleteConflict | undefined;
        const ids = body?.quotaConfigIds ?? [];
        const noms = ids
          .map((id) => quotaConfigs.find((quota) => quota.id === id)?.nom)
          .filter((nom): nom is string => Boolean(nom));

        setActionError(
          noms.length > 0
            ? `No s’ha esborrat cap quota: ${noms.map((nom) => `«${nom}»`).join(', ')} ${noms.length === 1 ? 'té' : 'tenen'} pagaments associats.`
            : 'No s’ha esborrat cap quota: alguna d’elles té pagaments associats.',
        );
      } else {
        setActionError(error instanceof ApiError ? error.message : 'No s’han pogut eliminar les quotes.');
      }
      setPendingDelete(false);
    } finally {
      setIsDeleting(false);
    }
  }

  // La germela és la quota activa del mateix tipus i categoria que s'activarà.
  function findSibling(quota: QuotaConfigResponseDTO): QuotaConfigResponseDTO | undefined {
    return quotaConfigs.find((other) =>
      other.id !== quota.id
      && other.tipus === quota.tipus
      && other.categoria === quota.categoria
      && other.activa,
    );
  }

  function requestToggle(quota: QuotaConfigResponseDTO) {
    setActionError(null);
    setPendingToggle({ quota, action: quota.activa ? 'deactivate' : 'activate' });
  }

  async function confirmToggle() {
    if (!pendingToggle) return;

    const { quota, action } = pendingToggle;
    setIsToggling(true);
    setActionError(null);

    try {
      if (action === 'activate') {
        await apiPatch<{ quotaConfig: QuotaConfigResponseDTO; deactivated: QuotaConfigResponseDTO[] }>(
          `/quotaConfigs/activate/${quota.id}`,
          {},
        );
        setSuccess({ message: `La quota «${quota.nom}» s’ha activat.` });
      } else {
        await apiPatch<QuotaConfigResponseDTO>(`/quotaConfigs/deactivate/${quota.id}`, {});
        setSuccess({ message: `La quota «${quota.nom}» s’ha desactivat.` });
      }

      setPendingToggle(null);

      // La llista es torna a demanar perquè el filtre actiu (actives/inactives/totes)
      // pot canviar quines quotes hi ha visibles. S'invaliden totes les combinacions
      // de filtres perquè les que ja s'haien visitat no mostrin dades obsoletes.
      await queryClient.invalidateQueries({ queryKey: quotaConfigsBaseQueryKey });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut actualitzar la quota.');
    } finally {
      setIsToggling(false);
    }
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

  function renderConfirmMessage() {
    if (!pendingToggle) return null;
    const { quota, action } = pendingToggle;

    if (action === 'activate') {
      const sibling = findSibling(quota);
      return (
        <>
          <p>
            S’activarà la quota <strong className="text-text">«{quota.nom}»</strong> de la categoria{' '}
            <strong className="text-text">«{quota.categoriaTipus ?? '—'}»</strong>.
          </p>
          <p className="mt-2">
            {sibling ? (
              <>
                Es desactivarà <strong className="text-text">«{sibling.nom}»</strong>, que és del mateix tipus
                i categoria.
              </>
            ) : (
              'Es desactivarà l’altra quota activa del mateix tipus i categoria, si n’hi ha alguna.'
            )}
          </p>
        </>
      );
    }

    return (
      <p>
        Es desactivarà la quota <strong className="text-text">«{quota.nom}»</strong>. La categoria{' '}
        <strong className="text-text">«{quota.categoriaTipus ?? '—'}»</strong> es quedarà sense cap quota
        activa del tipus <strong className="text-text">«{getTipusLabel(quota.tipus)}»</strong>.
      </p>
    );
  }

  function renderDeleteConfirmMessage() {
    const count = selectedIds.length;

    return (
      <>
        <p>
          S’han d’esborrar{' '}
          <strong className="text-text">
            {count === 1 ? 'la quota seleccionada' : `les ${count} quotes seleccionades`}
          </strong>
          . Aquesta acció no es pot desfer.
        </p>

        {selectedAmbPagaments.length > 0 ? (
          <p className="mt-2 text-red-700">
            Aquestes quotes tenen pagaments associats i{' '}
            {selectedAmbPagaments.length === 1 ? 'no es podrà esborrar' : 'no es podran esborrar'}:
            {' '}
            {selectedAmbPagaments.map((quota) => `«${quota.nom}»`).join(', ')}. Cal esborrar-los
            primer.
          </p>
        ) : (
          <p className="mt-2">
            {count === 1
              ? 'La quota no té pagaments associats, així que es podrà esborrar.'
              : 'Cap de les quotes seleccionades té pagaments associats, així que es podran esborrar.'}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Configuració de quotes</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {quotaConfigsQuery.isSuccess
              ? hasFilters
                ? `${total} quotes coincideixen amb els filtres`
                : `${total} quotes configurades`
              : 'Consulta imports, temporades i estat de cada quota.'}
          </p>
          {hasSelection ? (
            <p role="status" className="mt-1 text-sm font-medium text-text-secondary">
              {selectedIds.length === 1
                ? '1 quote seleccionada'
                : `${selectedIds.length} quotes seleccionades`}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            Nova Quota
          </button>

          <DeleteIconButton
            label={
              hasSelection
                ? `Elimina les ${selectedIds.length} quotes seleccionades`
                : 'Elimina les quotes seleccionades'
            }
            disabled={!hasSelection}
            onClick={() => {
              setActionError(null);
              setPendingDelete(true);
            }}
          />
        </div>
      </header>

      {success ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900"
        >
          <span className="min-w-0 flex-1">{success.message}</span>
          <div className="flex shrink-0 items-center gap-2">
            {success.action === 'show-inactives' ? (
              <button
                type="button"
                onClick={handleShowInactives}
                className="min-h-11 rounded-lg border border-green-300 bg-white px-3 text-sm font-semibold text-green-900 transition-colors hover:bg-green-100"
              >
                Veure les inactives
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setSuccess(null)}
              aria-label="Tanca el missatge"
              className="min-h-11 min-w-11 rounded-lg text-xl leading-none text-green-800 transition-colors hover:bg-green-100"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <QueryError message={actionError} onRetry={() => setActionError(null)} />
      ) : null}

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
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">Configuració de quotes</caption>
              <TableHeader>
                <tr>
                  <th scope="col" className="w-12 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={allLoadedSelected}
                      ref={(node) => {
                        if (node) node.indeterminate = someLoadedSelected;
                      }}
                      onChange={toggleAll}
                      aria-label="Selecciona totes les quotes"
                    />
                  </th>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Edita</span>
                  </th>
                  <th scope="col" className="px-5 py-3">Quota</th>
                  <th scope="col" className="px-5 py-3">Tipus</th>
                  <th scope="col" className="px-5 py-3">Categoria</th>
                  <th scope="col" className="px-5 py-3">Import</th>
                  <th scope="col" className="px-5 py-3">Temporades</th>
                  <th scope="col" className="px-5 py-3 text-center">Estat</th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {quotaConfigs.map((quota) => (
                  <tr key={quota.id} className="hover:bg-brand-50/60">
                    <td className="w-12 px-3 py-4 text-center align-middle">
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                        checked={selectedIds.includes(quota.id)}
                        onChange={() => toggleRow(quota.id)}
                        aria-label={`Selecciona la quota ${quota.nom}`}
                      />
                    </td>
                    <td className="px-2 py-4">
                      <EditIconButton
                        label={`Edita la quota ${quota.nom}`}
                        onClick={() => setEditingQuota(quota)}
                      />
                    </td>
                    <th scope="row" className="max-w-sm break-words px-5 py-4 font-semibold text-text">{quota.nom}</th>
                    <td className="px-5 py-4 text-text-secondary">{getTipusLabel(quota.tipus)}</td>
                    <td className="px-5 py-4 text-text-secondary">{quota.categoriaTipus ?? '—'}</td>
                    <td className="px-5 py-4 font-semibold tabular-nums text-text">{formatCurrency(quota.preuBase)}</td>
                    <td className="max-w-xs break-words px-5 py-4 text-text-secondary">{quota.temporadesAplicada.join(', ') || '—'}</td>
                    <td className="px-5 py-4">
                      <span className="flex justify-center">
                        <ToggleSwitch
                          checked={quota.activa}
                          onToggle={() => requestToggle(quota)}
                          label={quota.activa
                            ? `Desactiva la quota ${quota.nom}`
                            : `Activa la quota ${quota.nom}`}
                          isPending={isToggling && pendingToggle?.quota.id === quota.id}
                        />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 xl:hidden">
            {quotaConfigs.map((quota) => (
              <li key={quota.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={selectedIds.includes(quota.id)}
                      onChange={() => toggleRow(quota.id)}
                      aria-label={`Selecciona la quota ${quota.nom}`}
                    />
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold text-text">{quota.nom}</h2>
                      <p className="mt-1 text-sm text-text-secondary">
                        {getTipusLabel(quota.tipus)} · {quota.categoriaTipus ?? 'Sense categoria'}
                      </p>
                    </div>
                  </div>
                  <EditIconButton
                    label={`Edita la quota ${quota.nom}`}
                    onClick={() => setEditingQuota(quota)}
                  />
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
                <div className="mt-4 flex items-center justify-center gap-3 pt-4">
                  <ToggleSwitch
                    checked={quota.activa}
                    onToggle={() => requestToggle(quota)}
                    label={quota.activa
                      ? `Desactiva la quota ${quota.nom}`
                      : `Activa la quota ${quota.nom}`}
                    isPending={isToggling && pendingToggle?.quota.id === quota.id}
                  />
                  <span className="text-sm font-medium text-text-secondary">
                    {quota.activa ? 'Activa' : 'Desactivada'}
                  </span>
                </div>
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

      {isCreateOpen ? (
        <QuotaConfigDialog
          categories={categoriesQuery.data ?? []}
          onClose={() => setIsCreateOpen(false)}
          onCreated={handleCreated}
        />
      ) : null}

      {editingQuota ? (
        <QuotaConfigEditDialog
          quota={editingQuota}
          onClose={() => setEditingQuota(null)}
          onUpdated={handleQuotaUpdated}
        />
      ) : null}

      {pendingToggle ? (
        <ConfirmDialog
          title={pendingToggle.action === 'activate' ? 'Activar la quota' : 'Desactivar la quota'}
          message={renderConfirmMessage()}
          confirmLabel={pendingToggle.action === 'activate' ? 'Activa' : 'Desactiva'}
          isPending={isToggling}
          onConfirm={() => void confirmToggle()}
          onCancel={() => setPendingToggle(null)}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Eliminar les quotes seleccionades"
          message={renderDeleteConfirmMessage()}
          confirmLabel="Elimina"
          isPending={isDeleting}
          // Si alguna de les quotes té pagaments, el backend rebutjarà tot el
          // grup: no es permet confirmar una operació que no es pot fer.
          confirmDisabled={selectedAmbPagaments.length > 0}
          destructive
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(false)}
        />
      ) : null}
    </div>
  );
}
