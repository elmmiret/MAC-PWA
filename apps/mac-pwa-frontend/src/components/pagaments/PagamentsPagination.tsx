import type { RefObject } from 'react';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';

interface PagamentsPaginationProps {
  // Referència del sentinel: marca el final de la llista per carregar la pàgina
  // següent quan entra a la zona visible.
  sentinelRef: RefObject<HTMLDivElement | null>;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  onLoadMore: () => void;
}

/**
 * Controls de paginació de les llistes de pagaments: el sentinel del scroll
 * infinit, el botó «Carrega més pagaments» i l'avís de final de llista.
 */
export function PagamentsPagination({
  sentinelRef,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore,
}: PagamentsPaginationProps) {
  return (
    <div className="space-y-3">
      {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

      <p role="status" aria-live="polite" className="sr-only">
        {isFetchingNextPage ? 'S’estan carregant més pagaments…' : ''}
      </p>

      {isFetchingNextPage ? <LoadingSkeleton rows={2} label="Carregant més pagaments…" /> : null}

      {isFetchNextPageError ? (
        <QueryError
          message="No s’han pogut carregar més pagaments. Torna-ho a provar per continuar la llista."
          onRetry={onLoadMore}
          isRetrying={isFetchingNextPage}
        />
      ) : null}

      {hasNextPage && !isFetchNextPageError ? (
        <button
          type="button"
          onClick={onLoadMore}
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
  );
}
