import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CategoriaResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { PAGE_SIZE, useInfiniteList } from '../../hooks/useInfiniteList';
import { getUsuariDisplayName } from '../../lib/usuari';
import { EMPTY_USUARIS_FILTERS, buildUsuarisApiQuery } from '../../lib/usuaris-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { TableHeader } from '../ui/TableHeader';
import { PaymentsIconButton } from '../ui/PaymentsIconButton';
import { InfiniteListPagination } from '../ui/InfiniteListPagination';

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

  // El modal solo muestra los atletas de esta categoría: el resto de filtros van vacíos.
  const filters = useMemo(() => ({ ...EMPTY_USUARIS_FILTERS, categoriaId: categoria.id }), [categoria.id]);

  const atletesQuery = useInfiniteList<UsuariResponseDTO>({
    queryKey: ['usuaris', 'infinite', user?.id, filters],
    endpoint: '/usuaris/allUsuaris/paginated',
    params: buildUsuarisApiQuery(filters, PAGE_SIZE),
    enabled: user?.admin === true,
  });

  const atletes = atletesQuery.items;
  const total = atletesQuery.total;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const { hasNextPage, isFetchingNextPage, fetchNextPage, sentinelRef } = atletesQuery;

  // Cierra el modal y va a otra página con el filtro de búsqueda aplicado.
  // El identificador de la búsqueda es el número de soci (si el usuario no lo tiene,
  // se va a la página sin filtro).
  function goTo(path: string, numeroSoci: string | null) {
    onClose();
    navigate(numeroSoci ? `${path}?numeroSoci=${encodeURIComponent(numeroSoci)}` : path);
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
          {categoria.detalls ? (
            <p className="mt-1 break-words text-sm text-text-secondary">{categoria.detalls}</p>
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
            {/* Taula (escriptori). */}
            <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
              <table className="w-full min-w-[20rem] text-left text-sm">
                <caption className="sr-only">Atletes de la categoria {categoria.tipus}</caption>
                <TableHeader>
                  <tr>
                    <th scope="col" className="w-12 px-2 py-3">
                      <span className="sr-only">Perfil de l’usuari</span>
                    </th>
                    <th scope="col" className="w-12 px-2 py-3">
                      <span className="sr-only">Pagaments de l’usuari</span>
                    </th>
                    <th scope="col" className="px-4 py-3">Número de soci</th>
                    <th scope="col" className="px-4 py-3 text-center">Pagaments pendents</th>
                  </tr>
                </TableHeader>
                <tbody className="divide-y divide-muted">
                  {atletes.map((atleta: UsuariResponseDTO) => (
                    <tr key={atleta.id} className="hover:bg-brand-50/60">
                      <td className="px-2 py-3">
                        <ProfileIconButton
                          label={`Vés al perfil de ${atleta.numeroSoci ?? atleta.emailPrincipal}`}
                          onClick={() => goTo('/usuaris', atleta.numeroSoci)}
                        />
                      </td>
                      <td className="px-2 py-3">
                        <PaymentsIconButton
                          label={`Vés als pagaments de ${atleta.numeroSoci ?? atleta.emailPrincipal}`}
                          onClick={() => goTo('/pagaments', atleta.numeroSoci)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span className="block break-words font-medium text-text">
                          {atleta.numeroSoci ?? '—'}
                        </span>
                        <span className="block break-words text-xs text-text-secondary">
                          {getUsuariDisplayName(atleta)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {atleta.pagamentsPendents > 0 ? (
                          <span
                            title={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                            aria-label={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                            className="inline-flex justify-center"
                          >
                            <PendingIcon count={atleta.pagamentsPendents} />
                          </span>
                        ) : (
                          <span title="Cap pagament pendent" aria-label="Cap pagament pendent" className="inline-flex justify-center">
                            <PaidIcon />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Targetes (mòbil): les mateixes dades, en columnes apilades. */}
            <ul className="space-y-3 xl:hidden">
              {atletes.map((atleta: UsuariResponseDTO) => (
                <li key={atleta.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-text">{atleta.numeroSoci ?? '—'}</p>
                      <p className="break-words text-xs text-text-secondary">{getUsuariDisplayName(atleta)}</p>
                    </div>
                    <div className="shrink-0">
                      {atleta.pagamentsPendents > 0 ? (
                        <span
                          title={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                          aria-label={`${atleta.pagamentsPendents} ${atleta.pagamentsPendents === 1 ? 'pagament pendent' : 'pagaments pendents'}`}
                          className="inline-flex justify-center"
                        >
                          <PendingIcon count={atleta.pagamentsPendents} />
                        </span>
                      ) : (
                        <span title="Cap pagament pendent" aria-label="Cap pagament pendent" className="inline-flex justify-center">
                          <PaidIcon />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
                    <ProfileIconButton
                      label={`Vés al perfil de ${atleta.numeroSoci ?? atleta.emailPrincipal}`}
                      onClick={() => goTo('/usuaris', atleta.numeroSoci)}
                    />
                    <PaymentsIconButton
                      label={`Vés als pagaments de ${atleta.numeroSoci ?? atleta.emailPrincipal}`}
                      onClick={() => goTo('/pagaments', atleta.numeroSoci)}
                    />
                  </div>
                </li>
              ))}
            </ul>

            <InfiniteListPagination
              sentinelRef={sentinelRef}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              isFetchNextPageError={atletesQuery.isFetchNextPageError}
              onLoadMore={() => void fetchNextPage()}
              entity="atletes"
            />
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
