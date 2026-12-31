import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { NoticiaListResponseDTO, NoticiaResponseDTO } from 'shared';
import { useAuth } from '../hooks/useAuth';
import { PAGE_SIZE, useInfiniteList } from '../hooks/useInfiniteList';
import { todayInAppTimeZone } from '../lib/date';
import { formatDate } from '../lib/format';
import { ApiError, apiDelete } from '../lib/api';
import { invalidateNoticiesDependents } from '../lib/queryClient';
import {
  EMPTY_NOTICIES_FILTERS,
  buildNoticiesApiQuery,
  countActiveNoticiesFilters,
  hasActiveNoticiesFilters,
  mergeNoticiesFilters,
  parseNoticiesFilters,
  type NoticiesFiltersState,
} from '../lib/noticies-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { TableHeader } from '../components/ui/TableHeader';
import { InfiniteListPagination } from '../components/ui/InfiniteListPagination';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { NoticiesFilters } from '../components/noticies/NoticiesFilters';
import { NoticiaThumbnail } from '../components/noticies/NoticiaThumbnail';
import { NoticiaDetallDialog } from '../components/noticies/NoticiaDetallDialog';
import { NoticiaDialog } from '../components/noticies/NoticiaDialog';

export function NoticiesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  // La notícia oberta en el diàleg de lectura (null = cap).
  const [selectedNoticiaId, setSelectedNoticiaId] = useState<string | null>(null);
  // El diàleg de creació o d'edició (germà del diàleg de lectura: un <dialog>
  // dins d'un altre <dialog> depèn de les regles d'inertesa del top layer).
  const [dialog, setDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; noticia: NoticiaResponseDTO } | null
  >(null);
  // La notícia que es vol esborrar (espera la confirmació).
  const [pendingDelete, setPendingDelete] = useState<NoticiaResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseNoticiesFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveNoticiesFilters(filters);
  const hasFilters = hasActiveNoticiesFilters(filters);
  const today = todayInAppTimeZone();

  const noticiesQuery = useInfiniteList<NoticiaListResponseDTO>({
    queryKey: ['noticies', 'infinite', user?.id, filters],
    endpoint: '/noticies/paginated',
    params: buildNoticiesApiQuery(filters, PAGE_SIZE),
    enabled: Boolean(user),
  });

  const noticies = noticiesQuery.items;
  const total = noticiesQuery.total;

  function handleFiltersChange(next: NoticiesFiltersState) {
    setSearchParams(mergeNoticiesFilters(searchParams, next), { preventScrollReset: true });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Notícies</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {noticiesQuery.isSuccess
              ? hasFilters
                ? `${total} notícies coincideixen amb els filtres`
                : `${total} notícies`
              : 'Consulta les novetats del club.'}
          </p>
        </div>

        {user?.admin === true ? (
          <button
            type="button"
            onClick={() => setDialog({ mode: 'create' })}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Nova notícia
          </button>
        ) : null}
      </header>

      {actionMessage ? (
        <p role="status" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900">
          {actionMessage}
        </p>
      ) : null}

      <NoticiesFilters
        filters={filters}
        today={today}
        activeCount={activeFilterCount}
        onFiltersChange={handleFiltersChange}
        onClear={() =>
          setSearchParams(mergeNoticiesFilters(searchParams, EMPTY_NOTICIES_FILTERS), {
            preventScrollReset: true,
          })
        }
      />

      {noticiesQuery.isLoading ? <LoadingSkeleton rows={4} label="Carregant les notícies…" /> : null}

      {noticiesQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar les notícies. Comprova la connexió i torna-ho a provar."
          onRetry={() => void noticiesQuery.refetch()}
          isRetrying={noticiesQuery.isRefetching}
        />
      ) : null}

      {noticiesQuery.isSuccess && noticies.length === 0 ? (
        <EmptyState
          title="Encara no hi ha notícies"
          description="Quan es publiqui una notícia, la trobaràs aquí."
        />
      ) : null}

      {noticies.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
            {/* `table-fixed` amb l'amplada només a les columnes fixes: la
                columna «Títol» agafa sempre tot l'espai que queda, de manera
                que les files ocupen sempre el mateix espai. */}
            <table className="w-full min-w-[40rem] table-fixed text-left text-sm">
              <caption className="sr-only">Notícies del club</caption>
              <TableHeader>
                <tr>
                  <th scope="col" className="w-[9.5rem] px-5 py-3"></th>
                  <th scope="col" className="px-5 py-3">Títol</th>
                  <th scope="col" className="w-[9rem] px-5 py-3">Publicada</th>
                  <th scope="col" className="w-[7rem] px-5 py-3 text-center">Imatges</th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {noticies.map((noticia) => (
                  <tr key={noticia.id} className="hover:bg-brand-50/60">
                    <td className="px-5 py-4 align-middle">
                      <NoticiaThumbnail portada={noticia.portada} />
                    </td>
                    <th scope="row" className="px-5 py-4 align-middle text-left">
                      <button
                        type="button"
                        onClick={() => setSelectedNoticiaId(noticia.id)}
                        className="break-words text-left font-semibold text-text underline-offset-2 hover:text-brand-600 hover:underline focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        {noticia.titol}
                      </button>
                    </th>
                    <td className="whitespace-nowrap px-5 py-4 align-middle text-text-secondary">
                      {formatDate(noticia.createdAt)}
                    </td>
                    <td className="px-5 py-4 align-middle text-center tabular-nums text-text-secondary">
                      {noticia.numImatges}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 xl:hidden">
            {noticies.map((noticia) => (
              <li key={noticia.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start gap-3">
                  <NoticiaThumbnail portada={noticia.portada} size="lg" />
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold text-text">
                      <button
                        type="button"
                        onClick={() => setSelectedNoticiaId(noticia.id)}
                        className="text-left underline-offset-2 hover:text-brand-600 hover:underline focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        {noticia.titol}
                      </button>
                    </h2>
                    <p className="mt-1 text-sm text-text-secondary">{formatDate(noticia.createdAt)}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-text-secondary">
                  {noticia.numImatges === 0
                    ? 'Sense imatges'
                    : `${noticia.numImatges} ${noticia.numImatges === 1 ? 'imatge' : 'imatges'}`}
                </p>
              </li>
            ))}
          </ul>

          <InfiniteListPagination
            sentinelRef={noticiesQuery.sentinelRef}
            hasNextPage={noticiesQuery.hasNextPage}
            isFetchingNextPage={noticiesQuery.isFetchingNextPage}
            isFetchNextPageError={noticiesQuery.isFetchNextPageError}
            onLoadMore={() => void noticiesQuery.fetchNextPage()}
            entity="notícies"
          />
        </>
      ) : null}

      {selectedNoticiaId ? (
        <NoticiaDetallDialog
          noticiaId={selectedNoticiaId}
          isAdmin={user?.admin === true}
          onClose={() => setSelectedNoticiaId(null)}
          onRequestEdit={(noticia) => setDialog({ mode: 'edit', noticia })}
          onRequestDelete={(noticia) => setPendingDelete(noticia)}
        />
      ) : null}

      {dialog ? (
        <NoticiaDialog
          key={dialog.mode === 'edit' ? dialog.noticia.id : 'create'}
          mode={dialog.mode}
          noticia={dialog.mode === 'edit' ? dialog.noticia : undefined}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            setActionMessage(message);
            void invalidateNoticiesDependents();
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Esborra la notícia"
          message={
            <>
              <p>
                Vols esborrar la notícia{' '}
                <strong className="text-text">«{pendingDelete.titol}»</strong>?
              </p>
              <p className="mt-2">
                S&apos;esborraran també les seves imatges del Storage. L&apos;operació no es pot desfer.
              </p>
              {actionError ? (
                <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
                  {actionError}
                </p>
              ) : null}
            </>
          }
          confirmLabel="Esborra la notícia"
          destructive
          isPending={isDeleting}
          onConfirm={() => {
            setIsDeleting(true);
            setActionError(null);
            void apiDelete(`/noticies/${pendingDelete.id}`)
              .then(async () => {
                setPendingDelete(null);
                setSelectedNoticiaId(null);
                setActionMessage(`S’ha esborrat la notícia «${pendingDelete.titol}».`);
                await invalidateNoticiesDependents();
              })
              .catch((reason) => {
                setActionError(
                  reason instanceof ApiError ? reason.message : 'No s’ha pogut esborrar la notícia.',
                );
              })
              .finally(() => setIsDeleting(false));
          }}
          onCancel={() => {
            setPendingDelete(null);
            setActionError(null);
          }}
        />
      ) : null}
    </div>
  );
}
