import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { PagamentListResponseDTO, PaginatedPagamentsResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiGet, apiPatch } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { getUsuariDisplayName } from '../../lib/usuari';
import { todayInAppTimeZone } from '../../lib/date';
import {
  EMPTY_PAGAMENTS_FILTERS,
  buildPagamentsApiQuery,
  countActivePagamentsFilters,
  type PagamentsFiltersState,
} from '../../lib/pagaments-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { TableHeader } from '../ui/TableHeader';
import { PagamentsFilters } from '../pagaments/PagamentsFilters';
import { PagamentsEstatSelector } from '../pagaments/PagamentsEstatSelector';
import { PagamentDetails } from '../pagaments/PagamentDetails';
import { PagamentRowActions } from '../pagaments/PagamentRowActions';
import { PagamentEditDialog } from '../pagaments/PagamentEditDialog';
import { PagamentRetornatDialog } from '../pagaments/PagamentRetornatDialog';
import { PagamentStatusIcon } from '../pagaments/PagamentStatusIcon';
import { PaymentsPageIconButton } from '../ui/PaymentsPageIconButton';

interface UsuariPagamentsDialogProps {
  usuari: UsuariResponseDTO;
  // Categoria de l'usuari (es mostra sota el seu nom a la capçalera).
  categoryName: string;
  onClose: () => void;
}

// Mateixos valors que PagamentsPage perquè el diàleg es comporti igual que la pàgina.
const PAGAMENTS_PAGE_SIZE = 10;
const PAGAMENTS_STALE_TIME_MS = 5 * 60 * 1000;
const PAGAMENTS_GC_TIME_MS = 30 * 60 * 1000;

export function UsuariPagamentsDialog({ usuari, categoryName, onClose }: UsuariPagamentsDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [retornatId, setRetornatId] = useState<string | null>(null);

  // Els filtres són locals del diàleg (no viuen a la URL): l'usuari ja és fixat
  // pel filtre usuariId, que no es mostra.
  const [filters, setFilters] = useState<PagamentsFiltersState>({
    ...EMPTY_PAGAMENTS_FILTERS,
    usuariId: usuari.id,
  });

  const activeFilterCount = countActivePagamentsFilters(filters);

  const queryKey = ['pagaments', 'infinite', user?.id, filters] as const;

  const pagamentsQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedPagamentsResponseDTO>(
        `/pagaments/paginated${buildPagamentsApiQuery(filters, PAGAMENTS_PAGE_SIZE)}` +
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

  const pagaments = useMemo(
    () => pagamentsQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [pagamentsQuery.data],
  );
  const total = pagamentsQuery.data?.pages[0]?.total ?? 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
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

  // Marca un pagament com a pagat o cancel·lat.
  async function updateEstat(pagament: PagamentListResponseDTO, action: 'paid' | 'canceled') {
    setPendingId(pagament.id);
    setActionError(null);
    setSuccess(null);

    try {
      await apiPatch<{ updated: number }>(`/pagaments/${action}`, { ids: [pagament.id] });

      setSuccess(
        action === 'paid'
          ? `El pagament s’ha marcat com a pagat.`
          : `El pagament s’ha marcat com a cancel·lat.`,
      );

      // Es invaliden les llistes de pagaments (el diàleg i la pàgina).
      await queryClient.invalidateQueries({ queryKey: ['pagaments'] });
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'No s’ha pogut actualitzar el pagament.');
    } finally {
      setPendingId(null);
    }
  }

  // Tanca el diàleg i va a la pàgina de pagaments amb el filtre de l'usuari aplicat
  // (el número de soci es mostra al camp de número de soci de la pàgina).
  function goToPagamentsPage() {
    onClose();
    const numeroSoci = usuari.numeroSoci ? `?numeroSoci=${encodeURIComponent(usuari.numeroSoci)}` : '';
    navigate(`/pagaments${numeroSoci}`);
  }

  const isLoading = pagamentsQuery.isLoading;
  const isEmpty = pagamentsQuery.isSuccess && pagaments.length === 0;
  const errorMessage = pagamentsQuery.error instanceof ApiError
    ? pagamentsQuery.error.message
    : 'No s’han pogut carregar els pagaments. Comprova la connexió i torna-ho a provar.';
  const displayName = getUsuariDisplayName(usuari);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="usuari-pagaments-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="usuari-pagaments-title" className="text-lg font-semibold text-text">
            {displayName}
          </h2>
          <p className="mt-0.5 text-sm text-text-secondary">{categoryName}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <PaymentsPageIconButton
            label={`Vés als pagaments de ${displayName} a la pàgina de pagaments`}
            onClick={goToPagamentsPage}
          />
          <button
            type="button"
            aria-label="Tanca la finestra"
            onClick={onClose}
            className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100"
          >
            ×
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PagamentsEstatSelector
            value={filters.estat}
            onChange={(estat) => setFilters((current) => ({ ...current, estat }))}
          />

          <p className="text-sm font-medium text-text-secondary">
            {pagamentsQuery.isSuccess
              ? `${total} ${total === 1 ? 'pagament' : 'pagaments'}`
              : 'Carregant els pagaments…'}
          </p>
        </div>

        <PagamentsFilters
          filters={filters}
          categories={[]}
          today={todayInAppTimeZone()}
          activeCount={activeFilterCount}
          onFiltersChange={(next) => setFilters(next)}
          onClear={() => setFilters({ ...EMPTY_PAGAMENTS_FILTERS, usuariId: usuari.id })}
          showCerca={false}
          showCategoria={false}
        />

        {success ? (
          <p role="status" aria-live="polite" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900">
            {success}
          </p>
        ) : null}

        {actionError ? <QueryError message={actionError} onRetry={() => setActionError(null)} /> : null}

        {isLoading ? <LoadingSkeleton rows={4} label="Carregant els pagaments…" /> : null}

        {pagamentsQuery.isError ? (
          <QueryError message={errorMessage} onRetry={() => void pagamentsQuery.refetch()} isRetrying={pagamentsQuery.isRefetching} />
        ) : null}

        {isEmpty ? (
          <EmptyState
            title="Aquest usuari no té pagaments"
            description="Els pagaments que se li generin apareixeran aquí."
          />
        ) : null}

        {pagaments.length > 0 ? (
          <>
            <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-surface">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <caption className="sr-only">Pagaments de {displayName}</caption>
                <TableHeader>
                  <tr>
                    <th scope="col" className="px-4 py-3">Pagament</th>
                    <th scope="col" className="px-4 py-3 text-center">Estat</th>
                    <th scope="col" className="w-28 px-4 py-3">
                      <span className="sr-only">Accions</span>
                    </th>
                  </tr>
                </TableHeader>
                <tbody className="divide-y divide-muted">
                  {pagaments.map((pagament) => (
                    <tr key={pagament.id} className="align-top hover:bg-brand-50/60">
                      <th scope="row" className="px-4 py-4 text-left font-normal">
                        <PagamentDetails pagament={pagament} showUsuari={false} />
                      </th>
                      <td className="px-4 py-4 text-center align-middle">
                        <PagamentStatusIcon estat={pagament.estat} />
                      </td>
                      <td className="px-4 py-4 text-right align-middle">
                        <PagamentRowActions
                          pagament={pagament}
                          isPending={pendingId === pagament.id}
                          onMarkPaid={() => void updateEstat(pagament, 'paid')}
                          onMarkCanceled={() => void updateEstat(pagament, 'canceled')}
                          onEdit={() => setEditId(pagament.id)}
                          onMarkRetornat={() => setRetornatId(pagament.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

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
      </div>

      {editId ? (
        <PagamentEditDialog
          pagament={pagaments.find((pagament) => pagament.id === editId) ?? pagaments[0]!}
          onClose={() => setEditId(null)}
          onSaved={() => {
            setEditId(null);
            setSuccess('S’han desat els canvis del pagament.');
            void queryClient.invalidateQueries({ queryKey: ['pagaments'] });
          }}
        />
      ) : null}

      {retornatId ? (
        <PagamentRetornatDialog
          pagament={pagaments.find((pagament) => pagament.id === retornatId) ?? pagaments[0]!}
          onClose={() => setRetornatId(null)}
          onSaved={() => {
            setRetornatId(null);
            setSuccess('El pagament s’ha marcat com a retornat.');
            void queryClient.invalidateQueries({ queryKey: ['pagaments'] });
          }}
        />
      ) : null}

      <div className="flex shrink-0 justify-end border-t border-muted p-5 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
        >
          Tanca
        </button>
      </div>
    </dialog>
  );
}
