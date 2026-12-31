import type { RefObject } from 'react';
import { LoadingSkeleton, QueryError } from './QueryFeedback';

interface InfiniteListPaginationProps {
  // Referència del sentinel: marca el final de la llista per carregar la pàgina
  // següent quan entra a la zona visible.
  sentinelRef: RefObject<HTMLDivElement | null>;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  onLoadMore: () => void;
  // Nom de l'element que es carrega (en singular): «pagaments», «usuaris»…
  // Only es fa servir als textos del botó i de l'avís d'estat.
  entity: string;
}

/**
 * Controls de paginació de les llistes paginades: el sentinel del scroll
 * infinit, el botó «carrega més» i l'avís de final de llista.
 */
export function InfiniteListPagination({
  sentinelRef,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore,
  entity,
}: InfiniteListPaginationProps) {
  return (
    <div className="space-y-3">
      {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

      <p role="status" aria-live="polite" className="sr-only">
        {isFetchingNextPage ? `S’estan carregant més ${entity}…` : ''}
      </p>

      {isFetchingNextPage ? <LoadingSkeleton rows={2} label={`Carregant més ${entity}…`} /> : null}

      {isFetchNextPageError ? (
        <QueryError
          message={`No s’han pogut carregar més ${entity}. Torna-ho a provar per continuar la llista.`}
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
          {isFetchingNextPage ? 'Carregant…' : `Carrega més ${entity}`}
        </button>
      ) : null}

      {!hasNextPage ? (
        <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
      ) : null}
    </div>
  );
}
