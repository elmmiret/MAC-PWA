import { useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { PaginatedResponseDTO } from 'shared';
import { apiGet } from '../lib/api';

// Mida de pàgina, vigència de la resposta i temps de retenció en memòria: els
// mateixos valors per a totes les llistes paginades de l'aplicació.
export const PAGE_SIZE = 10;
export const LIST_STALE_TIME_MS = 5 * 60 * 1000;
export const LIST_GC_TIME_MS = 30 * 60 * 1000;

interface UseInfiniteListOptions {
  // Clau de la consulta. Cada combinació de filtres és una entrada diferent
  // de la memòria, i invalidar el prefix les invalida totes.
  queryKey: readonly unknown[];
  // Endpoint del backend (sense la query string).
  endpoint: string;
  // Query string amb el '?' inicial (el que retornen els buildXxxApiQuery).
  params: string;
  // Es pot desactivar la consulta (per exemple, si l'usuari no és admin).
  enabled?: boolean;
  // Temps de vigència de la resposta (per defecte, 5 minuts).
  staleTimeMs?: number;
  // Si en tornar a la pàgina s'ha de demanar la llista de nou. Per defecte no:
  // les pàgines ja carregades no es tornen a demanar.
  refetchOnMount?: boolean;
}

/**
 * Llista paginada amb cursor.
 *
 * Tota la lògica de paginació (consulta, cursor, sentinel de scroll infinit i
 * botó de «carrega més») viu aquí, de manera que totes les llistes paginades
 * de l'aplicació es comporten igual.
 *
 * El backend respon amb `{ data, nextCursor, total }`: la següent pàgina es
 * demana amb el cursor que devuelve l'última pàgina.
 */
export function useInfiniteList<T>({
  queryKey,
  endpoint,
  params,
  enabled = true,
  staleTimeMs = LIST_STALE_TIME_MS,
  refetchOnMount = false,
}: UseInfiniteListOptions) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedResponseDTO<T>>(
        `${endpoint}${params}` + (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: staleTimeMs,
    gcTime: LIST_GC_TIME_MS,
    refetchOnMount,
    refetchOnWindowFocus: false,
  });

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;

  // Sentinel: marca el final de la llista per carregar la pàgina següent quan
  // entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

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

  return {
    items,
    total,
    sentinelRef,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError: query.isFetchNextPageError,
    fetchNextPage,
    isLoading: query.isLoading,
    isSuccess: query.isSuccess,
    isError: query.isError,
    error: query.error,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
  };
}
