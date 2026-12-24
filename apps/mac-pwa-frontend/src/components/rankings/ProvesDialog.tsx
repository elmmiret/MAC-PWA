import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { ProvaListResponseDTO } from 'shared';
import { ApiError, apiDelete, apiPost } from '../../lib/api';
import { PAGE_SIZE, useInfiniteList } from '../../hooks/useInfiniteList';
import {
  PROVA_TIPUS_LABELS,
  PROVA_TIPUS_VALORS,
  type ProvaTipus,
} from '../../lib/rankings-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { DeleteIconButton } from '../ui/DeleteIconButton';
import { InfiniteListPagination } from '../ui/InfiniteListPagination';
import { TableHeader } from '../ui/TableHeader';

interface ProvesDialogProps {
  onClose: () => void;
  onChanged: (message: string) => void;
}

const inputClasses =
  'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function ProvesDialog({ onClose, onChanged }: ProvesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nom, setNom] = useState('');
  const [tipus, setTipus] = useState<ProvaTipus>('CURSES_PISTA');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const provesQuery = useInfiniteList<ProvaListResponseDTO>({
    queryKey: ['provas', 'infinite'],
    endpoint: '/provas/paginated',
    params: `?limit=${PAGE_SIZE}`,
  });

  const probes = provesQuery.items;

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving) onClose();
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nomTrim = nom.trim();
    if (!nomTrim) {
      setError('El nom de la prova és obligatori.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await apiPost('/provas', { nom: nomTrim, tipus });
      setNom('');
      onChanged(`S’ha creat la prova «${nomTrim}».`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut crear la prova.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(prova: ProvaListResponseDTO) {
    setIsDeleting(true);
    setError(null);

    try {
      await apiDelete('/provas', { ids: [prova.id] });
      onChanged(`S’ha esborrat la prova «${prova.nom}».`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut esborrar la prova.');
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="proves-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="proves-dialog-title" className="text-lg font-semibold text-text">Proves</h2>
          <p className="mt-1 text-sm text-text-secondary">
            El tipus de la prova decideix com s&apos;ordenen i com es mostren les marques.
          </p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          disabled={isSaving}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
        >
          ×
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
        <form onSubmit={(event) => void handleCreate(event)} className="space-y-3 rounded-2xl border border-brand-100 bg-surface/60 p-4">
          <h3 className="text-sm font-semibold text-text">Nova prova</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="prova-nom">Nom</label>
              <input
                id="prova-nom"
                type="text"
                className={inputClasses}
                value={nom}
                maxLength={120}
                autoComplete="off"
                onChange={(event) => {
                  setNom(event.target.value);
                  setError(null);
                }}
              />
            </div>
            <div>
              <label className={labelClasses} htmlFor="prova-tipus">Tipus</label>
              <select
                id="prova-tipus"
                className={inputClasses}
                value={tipus}
                onChange={(event) => setTipus(event.target.value as ProvaTipus)}
              >
                {PROVA_TIPUS_VALORS.map((valor) => (
                  <option key={valor} value={valor}>
                    {PROVA_TIPUS_LABELS[valor]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {isSaving ? 'Creant…' : 'Crea la prova'}
          </button>
        </form>

        {error ? (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
            {error}
          </p>
        ) : null}

        {provesQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant les proves…" /> : null}

        {provesQuery.isError ? (
          <QueryError
            message="No s’han pogut carregar les proves. Comprova la connexió i torna-ho a provar."
            onRetry={() => void provesQuery.refetch()}
            isRetrying={provesQuery.isRefetching}
          />
        ) : null}

        {provesQuery.isSuccess && probes.length === 0 ? (
          <EmptyState
            title="Encara no hi ha proves"
            description="Crea la primera prova: el seu tipus decideix com es mostren les marques dels rankings."
          />
        ) : null}

        {probes.length > 0 ? (
          <>
            {/* Taula (escriptori). */}
            <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
              <table className="w-full min-w-[24rem] text-left text-sm">
                <caption className="sr-only">Proves del club</caption>
                <TableHeader>
                  <tr>
                    <th scope="col" className="px-5 py-3">Prova</th>
                    <th scope="col" className="px-5 py-3">Tipus</th>
                    <th scope="col" className="px-5 py-3 text-center">Rankings</th>
                    <th scope="col" className="px-5 py-3"><span className="sr-only">Esborrar</span></th>
                  </tr>
                </TableHeader>
                <tbody className="divide-y divide-muted">
                  {probes.map((prova) => (
                    <tr key={prova.id} className="hover:bg-brand-50/60">
                      <th scope="row" className="px-5 py-4 font-semibold text-text">{prova.nom}</th>
                      <td className="px-5 py-4 text-text-secondary">
                        {PROVA_TIPUS_LABELS[prova.tipus as ProvaTipus] ?? prova.tipus}
                      </td>
                      <td className="px-5 py-4 text-center tabular-nums text-text">{prova.numRankings}</td>
                      <td className="px-5 py-4 text-right">
                        <DeleteIconButton
                          label={
                            prova.numRankings > 0
                              ? `No es pot esborrar ${prova.nom}: la prova té ${prova.numRankings} ranking(s) associats.`
                              : `Esborra la prova ${prova.nom}`
                          }
                          onClick={() => void handleDelete(prova)}
                          disabled={isDeleting || prova.numRankings > 0}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Targetes (mòbil): les mateixes dades, en columnes apilades. */}
            <ul className="space-y-3 xl:hidden">
              {probes.map((prova) => (
                <li key={prova.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                  <h3 className="break-words font-semibold text-text">{prova.nom}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-text-secondary">Tipus</dt>
                      <dd className="mt-1 text-text">
                        {PROVA_TIPUS_LABELS[prova.tipus as ProvaTipus] ?? prova.tipus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-text-secondary">Rankings</dt>
                      <dd className="mt-1 text-center tabular-nums text-text">{prova.numRankings}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
                    <DeleteIconButton
                      label={
                        prova.numRankings > 0
                          ? `No es pot esborrar ${prova.nom}: la prova té ${prova.numRankings} ranking(s) associats.`
                          : `Esborra la prova ${prova.nom}`
                      }
                      onClick={() => void handleDelete(prova)}
                      disabled={isDeleting || prova.numRankings > 0}
                    />
                  </div>
                </li>
              ))}
            </ul>

            <InfiniteListPagination
              sentinelRef={provesQuery.sentinelRef}
              hasNextPage={provesQuery.hasNextPage}
              isFetchingNextPage={provesQuery.isFetchingNextPage}
              isFetchNextPageError={provesQuery.isFetchNextPageError}
              onLoadMore={() => void provesQuery.fetchNextPage()}
              entity="proves"
            />
          </>
        ) : null}
      </div>
    </dialog>
  );
}
