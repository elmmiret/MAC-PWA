import type { PagamentListResponseDTO } from 'shared';
import { LIST_STALE_TIME_MS, PAGE_SIZE, useInfiniteList } from '../../hooks/useInfiniteList';
import { buildPagamentsApiQuery, type PagamentsFiltersState } from '../../lib/pagaments-filters';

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
 * És un wrapper del hook genèric `useInfiniteList`: tota la lògica de
 * paginació (consulta, cursor, sentinel de scroll infinit i botó de «carrega
 * més») viu al hook compartit, de manera que totes les llistes de pagaments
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
  staleTimeMs = LIST_STALE_TIME_MS,
  refetchOnMount = false,
}: UsePagamentsListOptions) {
  const list = useInfiniteList<T>({
    queryKey: ['pagaments', 'infinite', scope, filters],
    endpoint,
    params: buildPagamentsApiQuery(filters, PAGE_SIZE),
    enabled,
    staleTimeMs,
    refetchOnMount,
  });

  return {
    pagaments: list.items,
    total: list.total,
    sentinelRef: list.sentinelRef,
    hasNextPage: list.hasNextPage,
    isFetchingNextPage: list.isFetchingNextPage,
    isFetchNextPageError: list.isFetchNextPageError,
    fetchNextPage: list.fetchNextPage,
    isLoading: list.isLoading,
    isSuccess: list.isSuccess,
    isError: list.isError,
    error: list.error,
    isRefetching: list.isRefetching,
    refetch: list.refetch,
  };
}
