import type { RefObject } from 'react';
import { InfiniteListPagination } from '../ui/InfiniteListPagination';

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
 *
 * És un wrapper del component compartit `InfiniteListPagination`.
 */
export function PagamentsPagination({
  sentinelRef,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore,
}: PagamentsPaginationProps) {
  return (
    <InfiniteListPagination
      sentinelRef={sentinelRef}
      hasNextPage={hasNextPage}
      isFetchingNextPage={isFetchingNextPage}
      isFetchNextPageError={isFetchNextPageError}
      onLoadMore={onLoadMore}
      entity="pagaments"
    />
  );
}
