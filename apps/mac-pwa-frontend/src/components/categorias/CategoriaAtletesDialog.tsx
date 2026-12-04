import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { CategoriaResponseDTO, PaginatedUsuarisResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiGet } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { EMPTY_USUARIS_FILTERS, buildUsuarisApiQuery } from '../../lib/usuaris-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';

// Mismos valores que UsuarisPage para que el modal se comporte igual que la página.
const ATLETES_PAGE_SIZE = 10;
const ATLETES_STALE_TIME_MS = 5 * 60 * 1000;
const ATLETES_GC_TIME_MS = 30 * 60 * 1000;

interface CategoriaAtletesDialogProps {
  categoria: CategoriaResponseDTO;
  onClose: () => void;
}

// Botón de icono (persona): lleva a la página de usuarios con la búsqueda aplicada.
function ProfileIconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    </button>
  );
}

// Botón de icono (recibo): lleva a la página de pagos.
function PaymentsIconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
        <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
        <path d="M8 7h8" />
        <path d="M8 11h8" />
        <path d="M8 15h5" />
      </svg>
    </button>
  );
}

// Reloj ámbar: el usuario tiene pagos pendientes.
function PendingIcon({ count }: { count: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-amber-700">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {count}
    </span>
  );
}

// Tick verde: el usuario no tiene ningún pago pendiente.
function PaidIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-green-600" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function CategoriaAtletesDialog({ categoria, onClose }: CategoriaAtletesDialogProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // El modal solo muestra los atletas de esta categoría: el resto de filtros van vacíos.
  const filters = useMemo(() => ({ ...EMPTY_USUARIS_FILTERS, categoriaId: categoria.id }), [categoria.id]);

  const atletesQuery = useInfiniteQuery({
    queryKey: ['usuaris', 'infinite', user?.id, filters] as const,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated${buildUsuarisApiQuery(filters, ATLETES_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: user?.admin === true,
    staleTime: ATLETES_STALE_TIME_MS,
    gcTime: ATLETES_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const atletes = useMemo(
    () => atletesQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [atletesQuery.data],
  );
  const total = atletesQuery.data?.pages[0]?.total ?? 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Carga la página siguiente cuando el sentinel entra en la zona visible.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = atletesQuery;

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

  // Cierra el modal y va a otra página con el filtro de búsqueda aplicado.
  function goTo(path: string, cerca: string) {
    onClose();
    navigate(`${path}?cerca=${encodeURIComponent(cerca)}`);
  }

  const isLoading = atletesQuery.isLoading;
  const isEmpty = atletesQuery.isSuccess && atletes.length === 0;
  const errorMessage = atletesQuery.error instanceof ApiError
    ? atletesQuery.error.message
    : 'No s’han pogut carregar els atletes. Comprova la connexió i torna-ho a provar.';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="categoria-atletes-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="categoria-atletes-title" className="text-lg font-semibold text-text">
            Atletes {categoria.tipus}
          </h2>
          <p className="mt-0.5 text-sm text-text-secondary">
            {atletesQuery.isSuccess
              ? `${total} ${total === 1 ? 'atleta' : 'atletes'} de la categoria`
              : 'Carregant els atletes…'}
          </p>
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

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {isLoading ? <LoadingSkeleton rows={4} label="Carregant els atletes…" /> : null}

        {atletesQuery.isError ? (
          <QueryError message={errorMessage} onRetry={() => void atletesQuery.refetch()} isRetrying={atletesQuery.isRefetching} />
        ) : null}

        {isEmpty ? (
          <EmptyState
            title="No hi ha atletes en aquesta categoria"
            description="Els usuaris que s’assignin a aquesta categoria apareixeran aquí."
          />
        ) : null}

        {atletes.length > 0 ? (
          <>
            <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-surface">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <caption className="sr-only">Atletes de la categoria {categoria.tipus}</caption>
                <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                  <tr>
                    <th scope="col" className="w-12 px-2 py-3">
                      <span className="sr-only">Perfil de l’usuari</span>
                    </th>
                    <th scope="col" className="w-12 px-2 py-3">
                      <span className="sr-only">Pagaments de l’usuari</span>
                    </th>
                    <th scope="col" className="px-4 py-3">Nom</th>
                    <th scope="col" className="px-4 py-3">Primer cognom</th>
                    <th scope="col" className="px-4 py-3">Segon cognom</th>
                    <th scope="col" className="px-4 py-3 text-right">Pagaments pendents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-muted">
                  {atletes.map((atleta: UsuariResponseDTO) => (
                    <tr key={atleta.id} className="hover:bg-brand-50/60">
                      <td className="px-2 py-3">
                        <ProfileIconButton
                          label={`Vés al perfil de ${atleta.emailPrincipal}`}
                          onClick={() => goTo('/usuaris', atleta.emailPrincipal)}
                        />
                      </td>
                      <td className="px-2 py-3">
                        <PaymentsIconButton
                          label={`Vés als pagaments de ${atleta.emailPrincipal}`}
                          onClick={() => goTo('/pagaments', atleta.emailPrincipal)}
                        />
                      </td>
                      <td className="px-4 py-3 text-text">{atleta.nom ?? '—'}</td>
                      <td className="px-4 py-3 text-text-secondary">{atleta.cognom1 ?? '—'}</td>
                      <td className="px-4 py-3 text-text-secondary">{atleta.cognom2 ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {atleta.pagamentsPendents > 0 ? (
                          <span
                            title={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                            aria-label={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                            className="inline-flex justify-end"
                          >
                            <PendingIcon count={atleta.pagamentsPendents} />
                          </span>
                        ) : (
                          <span title="Cap pagament pendent" aria-label="Cap pagament pendent" className="inline-flex justify-end">
                            <PaidIcon />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3">
              {/* Sentinel: marca el final de la lista para cargar la página siguiente. */}
              <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

              <p role="status" aria-live="polite" className="sr-only">
                {isFetchingNextPage ? 'S’estan carregant més atletes…' : ''}
              </p>

              {isFetchingNextPage ? <LoadingSkeleton rows={2} label="Carregant més atletes…" /> : null}

              {atletesQuery.isFetchNextPageError ? (
                <QueryError
                  message="No s’han pogut carregar més atletes. Torna-ho a provar per continuar la llista."
                  onRetry={() => void fetchNextPage()}
                  isRetrying={isFetchingNextPage}
                />
              ) : null}

              {hasNextPage && !atletesQuery.isFetchNextPageError ? (
                <button
                  type="button"
                  onClick={() => void fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
                >
                  {isFetchingNextPage ? 'Carregant…' : 'Carrega més atletes'}
                </button>
              ) : null}

              {!hasNextPage ? (
                <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <div className="flex shrink-0 justify-end border-t border-muted p-5 sm:px-6">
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
