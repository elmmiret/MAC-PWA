import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { PaginatedResponseDTO } from 'shared';
import { apiGet } from '../lib/api';

// Mida de pàgina, vigència de la resposta i temps de retenció en memòria: els
// mateixos valors per a totes les llistes paginades de l'aplicació.
export const PAGE_SIZE = 10;
export const LIST_STALE_TIME_MS = 5 * 60 * 1000;
export const LIST_GC_TIME_MS = 30 * 60 * 1000;

// Màxim de pàgines que es carreguen buscant un element (200 files amb la mida
// de pàgina de l'app): és un límit de seguretat, no un límit real.
const MAX_PAGES_TO_LOAD = 20;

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

  const queryClient = useQueryClient();
  const { fetchNextPage } = query;

  /**
   * Torna a la primera pàgina i carrega les pàgines següents fins que es
   * trobi un element que compleixi el predicat (o fins que la llista s'acaba).
   *
   * Serveix perquè un element nou (per exemple, un usuari que s'acaba de
   * registrar) aparegui a la llista sense que l'administrador hagi de carregar
   * les pàgines a mà: la llista es pagina pel número de soci (ordre ascendent),
   * de manera que un número alt pot ser en una pàgina posterior.
   *
   * Retorna si l'element s'ha trobat. Si no, és que no coincideix amb els
   * filtres actius.
   */
  const loadUntilFound = useCallback(
    async (predicate: (item: T) => boolean): Promise<boolean> => {
      // La llista torna a la primera pàgina: les pàgines carregades poden no
      // correspondre a la llista nova (un element nou canvia l'ordre).
      await queryClient.resetQueries({ queryKey });

      for (let pagina = 0; pagina < MAX_PAGES_TO_LOAD; pagina += 1) {
        let dades = queryClient.getQueryData<InfiniteData<PaginatedResponseDTO<T>>>(queryKey);

        // Si el reinici encara no ha carregat la primera pàgina, s'espera.
        if (!dades) {
          try {
            await queryClient.refetchQueries({ queryKey });
          } catch {
            return false;
          }
          dades = queryClient.getQueryData<InfiniteData<PaginatedResponseDTO<T>>>(queryKey);
        }

        const files = dades?.pages.flatMap((pagina) => pagina.data) ?? [];

        if (files.some(predicate)) return true;

        // No hi ha més pàgines: l'element no coincideix amb els filtres.
        const ultima = dades?.pages[dades.pages.length - 1];
        if (!ultima?.nextCursor) return false;

        try {
          await fetchNextPage();
        } catch {
          // Si la pàgina següent no es pot carregar, es deixa estar: l'usuari
          // es podrà buscar amb el filtre exacte.
          return false;
        }
      }

      return false;
    },
    [fetchNextPage, queryClient, queryKey],
  );

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;

  // Sentinel: marca el final de la llista per carregar la pàgina següent quan
  // entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage } = query;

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
    loadUntilFound,
    isLoading: query.isLoading,
    isSuccess: query.isSuccess,
    isError: query.isError,
    error: query.error,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
  };
}
