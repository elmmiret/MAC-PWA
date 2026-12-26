import { useEffect, useRef, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { RemesaDetallDTO } from 'shared';
import { ApiError, apiGet } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../lib/format';
import { EMPTY_PAGAMENTS_FILTERS } from '../../lib/pagaments-filters';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { RemesaStatusIcon } from './RemesaStatusIcon';
import { PagamentStatusIcon } from '../pagaments/PagamentStatusIcon';
import { PagamentsPagination } from '../pagaments/PagamentsPagination';
import { TableHeader } from '../ui/TableHeader';
import { usePagamentsList } from '../pagaments/usePagamentsList';
import { REMESA_ESTAT_LABELS } from '../../lib/remeses-filters';

interface RemesaDetallDialogProps {
  remesaId: string;
  onClose: () => void;
}

export function RemesaDetallDialog({ remesaId, onClose }: RemesaDetallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  // La capçalera de la remesa (estat, dates i totals).
  const remesaQuery = useQuery({
    queryKey: ['remeses', 'detall', remesaId],
    queryFn: () => apiGet<RemesaDetallDTO>(`/remeses/${remesaId}`),
  });

  const remesa = remesaQuery.data;

  // Els rebuts: la mateixa llista paginada de pagaments de la pàgina, filtrada
  // per remesa. Una remesa amb molts rebuts es llegeix pàgina a pàgina.
  const {
    pagaments,
    total,
    sentinelRef,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = usePagamentsList({
    scope: user?.id,
    filters: { ...EMPTY_PAGAMENTS_FILTERS, remesaId },
    enabled: Boolean(user),
  });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="remesa-detall-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="remesa-detall-dialog-title" className="truncate text-lg font-semibold text-text">
            {remesa?.nom ?? 'Remesa'}
          </h2>
          {remesa ? (
            <p className="mt-0.5 truncate text-xs text-text-secondary">
              {remesa.idMissatge} · {total} rebuts · {formatCurrency(remesa.importTotal)}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100"
        >
          ×
        </button>
      </header>

      <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {remesaQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant la remesa…" /> : null}

        {remesaQuery.isError ? (
          <QueryError
            message={remesaQuery.error instanceof ApiError
              ? remesaQuery.error.message
              : 'No s’ha pogut carregar la remesa.'}
            onRetry={() => void remesaQuery.refetch()}
            isRetrying={remesaQuery.isRefetching}
          />
        ) : null}

        {remesa ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs font-medium text-text-secondary">Estat</dt>
                <dd className="mt-1 flex items-center gap-2 text-text">
                  <RemesaStatusIcon estat={remesa.estat} className="h-5 w-5" />
                  {REMESA_ESTAT_LABELS[remesa.estat]}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-secondary">Cobrament</dt>
                <dd className="mt-1 tabular-nums text-text">{remesa.dataCobrament}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-secondary">Rebuts</dt>
                <dd className="mt-1 tabular-nums text-text">{total}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-secondary">Import total</dt>
                <dd className="mt-1 font-semibold tabular-nums text-text">{formatCurrency(remesa.importTotal)}</dd>
              </div>
            </dl>

            {isLoading ? <LoadingSkeleton rows={3} label="Carregant els rebuts…" /> : null}

            {isError ? (
              <QueryError
                message={error instanceof ApiError
                  ? error.message
                  : 'No s’han pogut carregar els rebuts de la remesa.'}
                onRetry={() => void refetch()}
                isRetrying={isRefetching}
              />
            ) : null}

            {pagaments.length > 0 ? (
              <>
                {/* Taula (escriptori). */}
                <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 xl:block">
                  <table className="w-full min-w-[30rem] text-left text-sm">
                    <caption className="sr-only">Rebuts de la remesa</caption>
                    <TableHeader>
                      <tr>
                        <th scope="col" className="px-4 py-3">Sócia</th>
                        <th scope="col" className="px-4 py-3">Concepte</th>
                        <th scope="col" className="px-4 py-3 text-right">Import</th>
                        <th scope="col" className="px-4 py-3 text-center">Estat</th>
                        <th scope="col" className="px-4 py-3">Referència SEPA</th>
                      </tr>
                    </TableHeader>
                    <tbody className="divide-y divide-muted">
                      {pagaments.map((pagament) => (
                        <tr key={pagament.id} className="hover:bg-brand-50/60">
                          <th scope="row" className="px-4 py-3 text-left font-normal">
                            <span className="font-semibold text-text">
                              {pagament.usuariNumeroSoci ?? pagament.usuariEmail}
                            </span>
                            {pagament.usuariNom ? (
                              <span className="mt-0.5 block text-xs text-text-secondary">{pagament.usuariNom}</span>
                            ) : null}
                          </th>
                          <td className="px-4 py-3 text-text-secondary">{pagament.concepte}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-text">
                            {formatCurrency(pagament.preu)}
                          </td>
                          <td className="px-4 py-3 text-center align-middle">
                            <PagamentStatusIcon estat={pagament.estat} className="h-5 w-5" />
                            {pagament.motiuRetorn ? (
                              <span className="mt-1 block text-xs text-text-secondary">{pagament.motiuRetorn}</span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-text-secondary">{pagament.idExtremAExtrem}</td>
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
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-text">
                            {pagament.usuariNumeroSoci ?? pagament.usuariEmail}
                          </p>
                          {pagament.usuariNom ? (
                            <p className="break-words text-xs text-text-secondary">{pagament.usuariNom}</p>
                          ) : null}
                        </div>
                        <p className="shrink-0 font-semibold tabular-nums text-text">
                          {formatCurrency(pagament.preu)}
                        </p>
                      </div>
                      <p className="mt-2 break-words text-sm text-text-secondary">{pagament.concepte}</p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <PagamentStatusIcon estat={pagament.estat} className="h-5 w-5" />
                          {pagament.motiuRetorn ? (
                            <span className="text-xs text-text-secondary">{pagament.motiuRetorn}</span>
                          ) : null}
                        </span>
                        <span className="font-mono text-xs text-text-secondary">{pagament.idExtremAExtrem}</span>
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

            {total === 0 && !isLoading ? (
              <p className="text-center text-sm text-text-secondary">Aquesta remesa no té cap rebut.</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:p-6">
        <button
          type="button"
          disabled={!remesa}
          onClick={() => {
            onClose();
            // Es filtra pel NOM de la remesa (i no per l'id) perquè el camp
            // «Nom de la remesa» de la pàgina de pagaments mostri el filtre i
            // l'administrador el pugui ampliar o canviar.
            navigate(`/pagaments?remesaNom=${encodeURIComponent(remesa?.nom ?? '')}`);
          }}
          className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Veure els pagaments
        </button>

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
