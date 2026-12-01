import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import type { CategoriaResponseDTO, PaginatedUsuarisResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiGet } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { getUsuariDisplayName } from '../lib/usuari';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { UsuariAvatar } from '../components/usuaris/UsuariAvatar';
import { UsuariDialog } from '../components/usuaris/UsuariDialog';

// Nombre d'usuaris que es demanen per pàgina.
const USUARIS_PAGE_SIZE = 20;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const USUARIS_STALE_TIME_MS = 5 * 60 * 1000;
const USUARIS_GC_TIME_MS = 30 * 60 * 1000;

interface SelectedUsuari {
  usuari: UsuariResponseDTO;
  mode: 'view' | 'edit';
}

export function UsuarisPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<SelectedUsuari | null>(null);

  const usuarisQueryKey = ['usuaris', 'infinite', user?.id] as const;

  const usuarisQuery = useInfiniteQuery({
    queryKey: usuarisQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated?limit=${USUARIS_PAGE_SIZE}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: user?.admin === true,
    staleTime: USUARIS_STALE_TIME_MS,
    gcTime: USUARIS_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: user?.admin === true,
  });

  const usuaris = useMemo(
    () => usuarisQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [usuarisQuery.data],
  );
  const total = usuarisQuery.data?.pages[0]?.total ?? 0;

  const categoriesById = useMemo(
    () => new Map((categoriesQuery.data ?? []).map((categoria) => [categoria.id, categoria.tipus])),
    [categoriesQuery.data],
  );

  function getCategoryName(usuari: UsuariResponseDTO): string {
    if (!usuari.categoriaId) return 'Sense categoria';
    return categoriesById.get(usuari.categoriaId) ?? 'Categoria no disponible';
  }

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = usuarisQuery;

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

  function handleUpdated(updatedUsuari: UsuariResponseDTO) {
    // Actualitza l'usuari dins de la pàgina on es troba, sense invalidar la consulta
    // (invalidar tornaria a demanar totes les pàgines ja carregades).
    queryClient.setQueriesData<InfiniteData<PaginatedUsuarisResponseDTO>>(
      { queryKey: ['usuaris'] },
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                data: page.data.map((usuari) =>
                  usuari.id === updatedUsuari.id ? updatedUsuari : usuari,
                ),
              })),
            }
          : current,
    );
    setSelected((current) => current?.usuari.id === updatedUsuari.id
      ? { ...current, usuari: updatedUsuari }
      : current,
    );
  }

  const isLoading = usuarisQuery.isLoading || categoriesQuery.isLoading;
  const isEmpty = usuarisQuery.isSuccess && usuaris.length === 0;

  // El cursor pot quedar obsolet si l'usuari s'esborra o canvia el correu entre pàgines.
  const isCursorInvalid = usuarisQuery.isFetchNextPageError
    && usuarisQuery.error instanceof ApiError
    && usuarisQuery.error.status === 400;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
        >
          <span aria-hidden="true" className="text-xl">←</span>
          Torna a l’inici
        </Link>
      </div>

      <header>
        <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Usuaris</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {usuarisQuery.isSuccess
            ? `${total} usuaris no administradors`
            : 'Gestiona les dades dels usuaris del club.'}
        </p>
      </header>

      {isLoading ? <LoadingSkeleton rows={5} label="Carregant els usuaris i les categories…" /> : null}

      {usuarisQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar els usuaris. Comprova la connexió i torna-ho a provar."
          onRetry={() => void usuarisQuery.refetch()}
          isRetrying={usuarisQuery.isRefetching}
        />
      ) : null}

      {categoriesQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar les categories, així que no es podrà mostrar la categoria dels usuaris."
          onRetry={() => void categoriesQuery.refetch()}
          isRetrying={categoriesQuery.isRefetching}
        />
      ) : null}

      {isEmpty ? (
        <EmptyState title="No hi ha usuaris per mostrar" description="Els usuaris no administradors apareixeran aquí quan estiguin registrats." />
      ) : null}

      {usuaris.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Usuaris no administradors del club</caption>
              <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                <tr>
                  <th scope="col" className="px-5 py-3">Usuari</th>
                  <th scope="col" className="px-5 py-3 text-right">Accions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {usuaris.map((usuari) => {
                  const displayName = getUsuariDisplayName(usuari);
                  return (
                    <tr key={usuari.id} className="hover:bg-brand-50/60">
                      <th scope="row" className="p-0 font-normal">
                        <button
                          type="button"
                          onClick={() => setSelected({ usuari, mode: 'view' })}
                          aria-label={`Mostra totes les dades de ${displayName}`}
                          className="flex min-h-20 w-full items-center gap-4 px-5 py-3 text-left"
                        >
                          <UsuariAvatar usuari={usuari} />
                          <span className="min-w-0">
                            <span className="block break-words font-semibold text-text">{displayName}</span>
                            <span className="mt-1 block break-words text-xs font-normal text-text-secondary">{getCategoryName(usuari)}</span>
                          </span>
                        </button>
                      </th>
                      <td className="w-32 px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected({ usuari, mode: 'edit' })}
                          aria-label={`Edita ${displayName}`}
                          className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
                        >
                          Edita
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {usuaris.map((usuari) => {
              const displayName = getUsuariDisplayName(usuari);
              return (
                <li key={usuari.id} className="rounded-2xl border border-brand-100 bg-surface p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected({ usuari, mode: 'view' })}
                      aria-label={`Mostra totes les dades de ${displayName}`}
                      className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-brand-50"
                    >
                      <UsuariAvatar usuari={usuari} />
                      <span className="min-w-0">
                        <span className="block break-words font-semibold text-text">{displayName}</span>
                        <span className="block break-words text-xs text-text-secondary">{getCategoryName(usuari)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected({ usuari, mode: 'edit' })}
                      aria-label={`Edita ${displayName}`}
                      className="min-h-11 shrink-0 rounded-xl border border-brand-200 px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      Edita
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3">
            {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

            <p role="status" aria-live="polite" className="sr-only">
              {isFetchingNextPage ? 'S’estan carregant més usuaris…' : ''}
            </p>

            {isFetchingNextPage ? (
              <LoadingSkeleton rows={2} label="Carregant més usuaris…" />
            ) : null}

            {usuarisQuery.isFetchNextPageError ? (
              isCursorInvalid ? (
                <QueryError
                  message="La llista ha canviat i el cursor ja no és vàlid. Torna a carregar els usuaris des del principi."
                  onRetry={() => void queryClient.resetQueries({ queryKey: usuarisQueryKey })}
                  isRetrying={isFetchingNextPage}
                />
              ) : (
                <QueryError
                  message="No s’han pogut carregar més usuaris. Torna-ho a provar per continuar la llista."
                  onRetry={() => void fetchNextPage()}
                  isRetrying={isFetchingNextPage}
                />
              )
            ) : null}

            {hasNextPage && !usuarisQuery.isFetchNextPageError ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
              >
                {isFetchingNextPage ? 'Carregant…' : 'Carrega més usuaris'}
              </button>
            ) : null}

            {!hasNextPage ? (
              <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
            ) : null}
          </div>
        </>
      ) : null}

      {selected ? (
        <UsuariDialog
          key={`${selected.usuari.id}-${selected.mode}`}
          usuari={selected.usuari}
          categoryName={getCategoryName(selected.usuari)}
          initialMode={selected.mode}
          onClose={() => setSelected(null)}
          onUpdated={handleUpdated}
        />
      ) : null}
    </div>
  );
}
