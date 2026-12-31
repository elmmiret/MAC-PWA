import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { PagamentListResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { getUsuariDisplayName } from '../../lib/usuari';
import { todayInAppTimeZone } from '../../lib/date';
import {
  EMPTY_PAGAMENTS_FILTERS,
  countActivePagamentsFilters,
  type PagamentsFiltersState,
} from '../../lib/pagaments-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { TableHeader } from '../ui/TableHeader';
import { PagamentsFilters } from '../pagaments/PagamentsFilters';
import { PagamentsEstatSelector } from '../pagaments/PagamentsEstatSelector';
import { PagamentsPagination } from '../pagaments/PagamentsPagination';
import { usePagamentsList } from '../pagaments/usePagamentsList';
import { PagamentDetailsButton } from '../pagaments/PagamentDetailsButton';
import { PagamentDetallDialog } from '../pagaments/PagamentDetallDialog';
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

export function UsuariPagamentsDialog({ usuari, categoryName, onClose }: UsuariPagamentsDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [retornatId, setRetornatId] = useState<string | null>(null);
  const [detallId, setDetallId] = useState<string | null>(null);

  // Els filtres són locals del diàleg (no viuen a la URL): l'usuari ja és fixat
  // pel filtre usuariId, que no es mostra.
  const [filters, setFilters] = useState<PagamentsFiltersState>({
    ...EMPTY_PAGAMENTS_FILTERS,
    usuariId: usuari.id,
  });

  const activeFilterCount = countActivePagamentsFilters(filters);

  // La llista paginada és la mateixa de la pàgina de pagaments (hook compartit).
  const {
    pagaments,
    total,
    sentinelRef,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
    isLoading,
    isSuccess,
    isError,
    error,
    isRefetching,
    refetch,
  } = usePagamentsList({
    scope: user?.id,
    filters,
    enabled: user?.admin === true,
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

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

  const isEmpty = isSuccess && pagaments.length === 0;
  const errorMessage = error instanceof ApiError
    ? error.message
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
            {isSuccess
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

        {isError ? (
          <QueryError message={errorMessage} onRetry={() => void refetch()} isRetrying={isRefetching} />
        ) : null}

        {isEmpty ? (
          <EmptyState
            title="Aquest usuari no té pagaments"
            description="Els pagaments que se li generin apareixeran aquí."
          />
        ) : null}

        {pagaments.length > 0 ? (
          <>
            {/* Taula (escriptori). */}
            <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
              <table className="w-full min-w-[22rem] text-left text-sm">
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
                        <PagamentDetailsButton
                          pagament={pagament}
                          showUsuari={false}
                          onOpen={() => setDetallId(pagament.id)}
                        />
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

            {/* Targetes (mòbil): les mateixes dades, en columnes apilades. */}
            <ul className="space-y-3 xl:hidden">
              {pagaments.map((pagament) => (
                <li key={pagament.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <PagamentDetailsButton
                        pagament={pagament}
                        showUsuari={false}
                        onOpen={() => setDetallId(pagament.id)}
                      />
                    </div>
                    <PagamentStatusIcon estat={pagament.estat} className="h-5 w-5 shrink-0" />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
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

            <PagamentsPagination
              sentinelRef={sentinelRef}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              isFetchNextPageError={isFetchNextPageError}
              onLoadMore={() => void fetchNextPage()}
            />
          </>
        ) : null}
      </div>

      {detallId ? (
        <PagamentDetallDialog
          pagamentId={detallId}
          onClose={() => setDetallId(null)}
          onSaved={() => {
            setSuccess('S’han desat els canvis del pagament.');
            void queryClient.invalidateQueries({ queryKey: ['pagaments'] });
          }}
        />
      ) : null}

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
