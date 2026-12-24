import { useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { PaginatedResponseDTO, PagamentListResponseDTO } from 'shared';
import { apiGet } from '../../lib/api';
import { buildPagamentsApiQuery, type PagamentsFiltersState } from '../../lib/pagaments-filters';

// Nombre de pagaments que es demanen per pàgina.
const PAGAMENTS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const PAGAMENTS_STALE_TIME_MS = 5 * 60 * 1000;
const PAGAMENTS_GC_TIME_MS = 30 * 60 * 1000;

interface UsePagamentsListOptions {
  // Àmbit de la llista: distingeix la pàgina de pagaments del diàleg d'un
  // usuari o del detall d'una remesa, perquè cadascú tingui la seva clau de
  // memòria.
  scope: string | undefined;
  // Filtres que s'apliquen a la consulta.
  filters: PagamentsFiltersState;
  // Endpoint del backend. Per defecte, el llistat administratiu; la llista
  // «els meus pagaments» fa servir el seu (/pagaments/me/paginated).
  endpoint?: string;
  // Es pot desactivar la consulta (per exemple, si l'usuari no és admin).
  enabled?: boolean;
  // Temps de vigència de la resposta (per defecte, 5 minuts).
  staleTimeMs?: number;
  // Si en tornar a la pàgina s'ha de demanar la llista de nou. Per defecte no:
  // les pàgines ja carregades no es tornen a demanar.
  refetchOnMount?: boolean;
}

/**
 * Llista paginada de pagaments.
 *
 * Tota la lògica de paginació (consulta, cursor, sentinel de scroll infinit i
 * botó de «carrega més») viu aquí, de manera que totes les llistes de pagaments
 * es comporten igual: la pàgina principal, la pàgina «els meus pagaments», el
 * diàleg de pagaments d'un usuari i els diàlegs de detall i de conciliació
 * d'una remesa.
 *
 * La clau de consulta és ['pagaments', 'infinite', àmbit, filtres]: invalidar
 * el prefix ['pagaments', 'infinite'] les invalida totes.
 */
export function usePagamentsList<T = PagamentListResponseDTO>({
  scope,
  filters,
  endpoint = '/pagaments/paginated',
  enabled = true,
  staleTimeMs = PAGAMENTS_STALE_TIME_MS,
  refetchOnMount = false,
}: UsePagamentsListOptions) {
  const query = useInfiniteQuery({
    queryKey: ['pagaments', 'infinite', scope, filters] as const,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedResponseDTO<T>>(
        `${endpoint}${buildPagamentsApiQuery(filters, PAGAMENTS_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: staleTimeMs,
    gcTime: PAGAMENTS_GC_TIME_MS,
    refetchOnMount,
    refetchOnWindowFocus: false,
  });

  const pagaments = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );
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
    pagaments,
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
