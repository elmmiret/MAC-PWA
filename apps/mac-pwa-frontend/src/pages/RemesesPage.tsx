import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { PaginatedRemesesResponseDTO, RemesaResponseDTO } from 'shared';
import { ApiError, apiFetch, apiGet, apiPatch, apiPost } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { TableHeader } from '../components/ui/TableHeader';
import { formatCurrency } from '../lib/format';
import { todayInAppTimeZone } from '../lib/date';
import {
  EMPTY_REMESES_FILTERS,
  buildRemesesApiQuery,
  countActiveRemesesFilters,
  hasActiveRemesesFilters,
  mergeRemesesFilters,
  parseRemesesFilters,
  type RemesesFiltersState,
} from '../lib/remeses-filters';
import { RemesesFilters } from '../components/remeses/RemesesFilters';
import { RemesaEstatSelector } from '../components/remeses/RemesaEstatSelector';
import { RemesaStatusIcon } from '../components/remeses/RemesaStatusIcon';
import { RemesaCreateDialog } from '../components/remeses/RemesaCreateDialog';
import { RemesaDetallDialog } from '../components/remeses/RemesaDetallDialog';
import { RemesaConciliarDialog } from '../components/remeses/RemesaConciliarDialog';
import { ConfiguracioClubDialog } from '../components/remeses/ConfiguracioClubDialog';

// Nombre de remeses que es demanen per pàgina.
const REMESES_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const REMESES_STALE_TIME_MS = 5 * 60 * 1000;
const REMESES_GC_TIME_MS = 30 * 60 * 1000;

const actionButtonClasses =
  'min-h-11 rounded-xl border border-brand-200 bg-surface px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50';

export function RemesesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [detallId, setDetallId] = useState<string | null>(null);
  const [conciliarId, setConciliarId] = useState<string | null>(null);
  const [pendingAnular, setPendingAnular] = useState<RemesaResponseDTO | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseRemesesFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveRemesesFilters(filters);
  const hasFilters = hasActiveRemesesFilters(filters);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  const cercaDebounced = useDebouncedValue(filters.cerca, 300);
  const queryFilters = useMemo(() => ({ ...filters, cerca: cercaDebounced }), [filters, cercaDebounced]);

  const remesesQueryKey = ['remeses', 'infinite', user?.id, queryFilters] as const;

  // Clave base de la lista: cada combinación de filtros es una entrada distinta de
  // la caché, así que hay que invalidarlas todas (no solo la que está abierta).
  const remesesBaseQueryKey = ['remeses', 'infinite', user?.id] as const;

  const remesesQuery = useInfiniteQuery({
    queryKey: remesesQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedRemesesResponseDTO>(
        `/remeses/paginated${buildRemesesApiQuery(queryFilters, REMESES_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: user?.admin === true,
    staleTime: REMESES_STALE_TIME_MS,
    gcTime: REMESES_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const remeses = useMemo(
    () => remesesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [remesesQuery.data],
  );
  const total = remesesQuery.data?.pages[0]?.total ?? 0;

  function handleFiltersChange(next: RemesesFiltersState) {
    setSearchParams(mergeRemesesFilters(searchParams, next), { preventScrollReset: true });
  }

  function handleClearFilters() {
    setSearchParams(mergeRemesesFilters(searchParams, EMPTY_REMESES_FILTERS), {
      replace: true,
      preventScrollReset: true,
    });
  }

  // Descarrega el fitxer XML de la remesa. Cal demanar-lo amb l'XML en brut:
  // apiGet interpretaria la resposta com a JSON.
  async function downloadXml(remesa: RemesaResponseDTO) {
    setPendingId(remesa.id);
    setActionError(null);
    setSuccess(null);

    try {
      const response = await apiFetch(`/remeses/${remesa.id}/xml`);

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => ({}));
        const message =
          typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
            ? body.message
            : `Error ${response.status}`;
        throw new ApiError(message, response.status, body);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${remesa.idMissatge}.xml`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setSuccess(`S’ha descarregat el fitxer XML de la remesa «${remesa.nom}».`);
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut descarregar el fitxer XML.');
    } finally {
      setPendingId(null);
    }
  }

  // Marca la remesa com a enviada al banc.
  async function marcarEnviada(remesa: RemesaResponseDTO) {
    setPendingId(remesa.id);
    setActionError(null);
    setSuccess(null);

    try {
      await apiPatch<RemesaResponseDTO>(`/remeses/${remesa.id}/marcar-enviada`, {});
      setSuccess(`La remesa «${remesa.nom}» s’ha marcat com a enviada.`);

      await queryClient.invalidateQueries({ queryKey: remesesBaseQueryKey });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut marcar la remesa com a enviada.');
    } finally {
      setPendingId(null);
    }
  }

  // Anul·la la remesa: els rebuts tornen a pendents.
  async function anularRemesa() {
    if (!pendingAnular) return;

    setIsSubmitting(true);
    setActionError(null);

    try {
      await apiPost<RemesaResponseDTO>(`/remeses/${pendingAnular.id}/anullar`, {});
      setSuccess(`La remesa «${pendingAnular.nom}» s’ha anul·lat i els rebuts han tornat a pendents.`);
      setPendingAnular(null);

      await queryClient.invalidateQueries({ queryKey: remesesBaseQueryKey });
      // Els rebuts alliberats tornen a la llista de pagaments.
      await queryClient.invalidateQueries({ queryKey: ['pagaments'] });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut anul·lar la remesa.');
    } finally {
      setIsSubmitting(false);
    }
  }

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = remesesQuery;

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

  const isEmpty = remesesQuery.isSuccess && remeses.length === 0;
  const errorMessage =
    remesesQuery.error instanceof ApiError
      ? remesesQuery.error.message
      : 'No s’han pogut carregar les remeses. Comprova la connexió i torna-ho a provar.';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Remeses</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {remesesQuery.isSuccess
              ? hasFilters
                ? `${total} remeses coincideixen amb els filtres`
                : `${total} remeses`
              : 'Genera i gestiona les remeses SEPA del club.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Configuració SEPA
          </button>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="min-h-11 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Crea remesa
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

      <RemesaEstatSelector
        value={filters.estat}
        onChange={(estat) => handleFiltersChange({ ...filters, estat })}
      />

      <RemesesFilters
        filters={filters}
        today={todayInAppTimeZone()}
        activeCount={activeFilterCount}
        onFiltersChange={handleFiltersChange}
        onClear={handleClearFilters}
      />

      {remesesQuery.isLoading ? <LoadingSkeleton rows={5} label="Carregant les remeses…" /> : null}

      {remesesQuery.isError ? (
        <QueryError
          message={errorMessage}
          onRetry={() => void remesesQuery.refetch()}
          isRetrying={remesesQuery.isRefetching}
        />
      ) : null}

      {isEmpty ? (
        hasFilters ? (
          <div className="space-y-4">
            <EmptyState
              title="Cap remesa coincideix amb els filtres"
              description="Prova a canviar o netejar els filtres per veure altres remeses del club."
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
          <EmptyState
            title="No hi ha remeses per mostrar"
            description="Crea una remesa per enviar els rebuts pendents al banc."
          />
        )
      ) : null}

      {remeses.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full min-w-[54rem] text-left text-sm">
              <caption className="sr-only">Remeses SEPA del club</caption>
              <TableHeader>
                <tr>
                  <th scope="col" className="px-5 py-3">Remesa</th>
                  <th scope="col" className="px-5 py-3">Cobrament</th>
                  <th scope="col" className="px-5 py-3 text-center">Rebuts</th>
                  <th scope="col" className="px-5 py-3 text-right">Import</th>
                  <th scope="col" className="px-5 py-3 text-center">Estat</th>
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Accions</span>
                  </th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {remeses.map((remesa) => (
                  <tr key={remesa.id} className="align-top hover:bg-brand-50/60">
                    <th scope="row" className="px-5 py-5 text-left font-normal">
                      <button
                        type="button"
                        onClick={() => setDetallId(remesa.id)}
                        className="text-left font-semibold text-text underline-offset-2 hover:underline"
                      >
                        {remesa.nom}
                      </button>
                      <span className="mt-0.5 block font-mono text-xs text-text-secondary">{remesa.idMissatge}</span>
                    </th>
                    <td className="px-5 py-5 tabular-nums text-text-secondary">{remesa.dataCobrament}</td>
                    <td className="px-5 py-5 text-center align-middle tabular-nums text-text-secondary">
                      {remesa.nombrePagaments}
                    </td>
                    <td className="px-5 py-5 text-right align-middle font-semibold tabular-nums text-text">
                      {formatCurrency(remesa.importTotal)}
                    </td>
                    <td className="px-5 py-5 text-center align-middle">
                      <RemesaStatusIcon estat={remesa.estat} />
                    </td>
                    <td className="px-5 py-5 align-middle">
                      <RemesaAccions
                        remesa={remesa}
                        isPending={pendingId === remesa.id}
                        onDetall={() => setDetallId(remesa.id)}
                        onDownloadXml={() => void downloadXml(remesa)}
                        onMarcarEnviada={() => void marcarEnviada(remesa)}
                        onConciliar={() => setConciliarId(remesa.id)}
                        onAnular={() => setPendingAnular(remesa)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {remeses.map((remesa) => (
              <li key={remesa.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold text-text">{remesa.nom}</h2>
                    <p className="mt-0.5 font-mono text-xs text-text-secondary">{remesa.idMissatge}</p>
                  </div>
                  <RemesaStatusIcon estat={remesa.estat} />
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-muted pt-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Cobrament</dt>
                    <dd className="mt-1 tabular-nums text-text">{remesa.dataCobrament}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Rebuts</dt>
                    <dd className="mt-1 tabular-nums text-text">{remesa.nombrePagaments}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-xs font-medium text-text-secondary">Import</dt>
                    <dd className="mt-1 font-semibold tabular-nums text-text">{formatCurrency(remesa.importTotal)}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-muted pt-3">
                  <RemesaAccions
                    remesa={remesa}
                    isPending={pendingId === remesa.id}
                    onDetall={() => setDetallId(remesa.id)}
                    onDownloadXml={() => void downloadXml(remesa)}
                    onMarcarEnviada={() => void marcarEnviada(remesa)}
                    onConciliar={() => setConciliarId(remesa.id)}
                    onAnular={() => setPendingAnular(remesa)}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-3">
            {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

            <p role="status" aria-live="polite" className="sr-only">
              {isFetchingNextPage ? 'S’estan carregant més remeses…' : ''}
            </p>

            {isFetchingNextPage ? (
              <LoadingSkeleton rows={2} label="Carregant més remeses…" />
            ) : null}

            {remesesQuery.isFetchNextPageError ? (
              <QueryError
                message="No s’han pogut carregar més remeses. Torna-ho a provar per continuar la llista."
                onRetry={() => void fetchNextPage()}
                isRetrying={isFetchingNextPage}
              />
            ) : null}

            {hasNextPage && !remesesQuery.isFetchNextPageError ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
              >
                {isFetchingNextPage ? 'Carregant…' : 'Carrega més remeses'}
              </button>
            ) : null}

            {!hasNextPage ? (
              <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
            ) : null}
          </div>
        </>
      ) : null}

      {isCreateOpen ? (
        <RemesaCreateDialog
          onClose={() => setIsCreateOpen(false)}
          onCreated={(remesa) => {
            setIsCreateOpen(false);
            setSuccess(`S’ha creat la remesa «${remesa.nom}» amb ${remesa.nombrePagaments} rebuts.`);

            void queryClient.invalidateQueries({ queryKey: remesesBaseQueryKey });
            // Els rebuts passen a EN_REMESA: la llista de pagaments canvia.
            void queryClient.invalidateQueries({ queryKey: ['pagaments'] });
          }}
        />
      ) : null}

      {isConfigOpen ? (
        <ConfiguracioClubDialog
          onClose={() => setIsConfigOpen(false)}
          onSaved={(configuracio) => {
            setIsConfigOpen(false);
            setSuccess(`S’ha desat la configuració SEPA del club (${configuracio.ibanCreditor}).`);
          }}
        />
      ) : null}

      {detallId ? <RemesaDetallDialog remesaId={detallId} onClose={() => setDetallId(null)} /> : null}

      {conciliarId ? (
        <RemesaConciliarDialog
          remesaId={conciliarId}
          onClose={() => setConciliarId(null)}
          onConciliada={(resposta) => {
            setConciliarId(null);
            setSuccess(
              `La remesa s’ha conciliat: ${resposta.pagats} rebuts pagats i ${resposta.retornats} retornats.`,
            );

            void queryClient.invalidateQueries({ queryKey: remesesBaseQueryKey });
            void queryClient.invalidateQueries({ queryKey: ['pagaments'] });
          }}
        />
      ) : null}

      {pendingAnular ? (
        <ConfirmDialog
          title="Anul·lar la remesa"
          message={
            <>
              <p>
                S’anul·larà la remesa «{pendingAnular.nom}» i els {pendingAnular.nombrePagaments} rebuts
                que hi ha passaran a l’estat pendent per poder-los facturar en una altra remesa.
              </p>
              <p className="mt-2">Aquesta acció no es pot desfer.</p>
            </>
          }
          confirmLabel="Anul·la la remesa"
          isPending={isSubmitting}
          destructive
          onConfirm={() => void anularRemesa()}
          onCancel={() => setPendingAnular(null)}
        />
      ) : null}
    </div>
  );
}

interface RemesaAccionsProps {
  remesa: RemesaResponseDTO;
  isPending: boolean;
  onDetall: () => void;
  onDownloadXml: () => void;
  onMarcarEnviada: () => void;
  onConciliar: () => void;
  onAnular: () => void;
}

// Accions de la remesa segons l'estat: cada estat permet unes operacions i no
// unes altres (ho valida el backend).
function RemesaAccions({
  remesa,
  isPending,
  onDetall,
  onDownloadXml,
  onMarcarEnviada,
  onConciliar,
  onAnular,
}: RemesaAccionsProps) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" onClick={onDetall} className={actionButtonClasses}>
        Detall
      </button>

      {remesa.estat !== 'ANULLADA' ? (
        <button type="button" onClick={onDownloadXml} disabled={isPending} className={actionButtonClasses}>
          XML
        </button>
      ) : null}

      {remesa.estat === 'GENERADA' ? (
        <button
          type="button"
          onClick={onMarcarEnviada}
          disabled={isPending}
          className="min-h-11 rounded-xl bg-brand-500 px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Envia
        </button>
      ) : null}

      {remesa.estat === 'ENVIADA' ? (
        <button
          type="button"
          onClick={onConciliar}
          disabled={isPending}
          className="min-h-11 rounded-xl bg-brand-500 px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Concilia
        </button>
      ) : null}

      {remesa.estat === 'GENERADA' || remesa.estat === 'ENVIADA' ? (
        <button type="button" onClick={onAnular} disabled={isPending} className={actionButtonClasses}>
          Anul·la
        </button>
      ) : null}
    </div>
  );
}
