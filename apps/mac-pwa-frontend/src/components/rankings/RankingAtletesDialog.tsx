import { useEffect, useMemo, useRef, useState } from 'react';
import type { AtletaRankingListResponseDTO, RankingListResponseDTO } from 'shared';
import { useAuth } from '../../hooks/useAuth';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PAGE_SIZE, useInfiniteList } from '../../hooks/useInfiniteList';
import {
  EMPTY_ATLETA_RANKINGS_FILTERS,
  buildAtletaRankingsApiQuery,
  countActiveAtletaRankingsFilters,
  type AtletaRankingsFiltersState,
} from '../../lib/atleta-rankings-filters';
import { PROVA_TIPUS_LABELS, RANKING_SEXE_LABELS, type ProvaTipus } from '../../lib/rankings-filters';
import { formatDate } from '../../lib/format';
import { todayInAppTimeZone } from '../../lib/date';
import { CollapsibleFiltersPanel } from '../filters/CollapsibleFiltersPanel';
import { DateRangeGroup } from '../filters/DateRangeGroup';
import { FilterField } from '../filters/FilterField';
import { FilterGroup } from '../filters/FilterGroup';
import { filterInputClasses } from '../filters/filterStyles';
import { EmptyState, LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { InfiniteListPagination } from '../ui/InfiniteListPagination';
import { TableHeader } from '../ui/TableHeader';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EditIconButton } from '../ui/EditIconButton';
import { DeleteIconButton } from '../ui/DeleteIconButton';
import { AtletaRankingDialog } from './AtletaRankingDialog';
import { invalidateRankingsDependents } from '../../lib/queryClient';
import { ApiError, apiDelete } from '../../lib/api';

interface RankingAtletesDialogProps {
  ranking: RankingListResponseDTO;
  // Només l'administrador pot afegir, editar i treure atletes.
  isAdmin: boolean;
  onClose: () => void;
  onChanged: (message: string) => void;
}

// Nom complet de l'atleta (les parts que no són buides, unides per un espai).
function buildNom(atleta: AtletaRankingListResponseDTO): string {
  return [atleta.nom, atleta.cognom1, atleta.cognom2].filter(Boolean).join(' ');
}

/**
 * Diàleg amb els atletes d'un ranking.
 *
 * La llista és la mateixa de l'administrador: paginada amb cursor, ordenada
 * pel millor resultat (el backend ho fa segons el tipus de la prova) i filtrada
 * pel nom de l'atleta, la localitat i la data de la marca.
 */
export function RankingAtletesDialog({ ranking, isAdmin, onClose, onChanged }: RankingAtletesDialogProps) {
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [filters, setFilters] = useState<AtletaRankingsFiltersState>(EMPTY_ATLETA_RANKINGS_FILTERS);
  const [editing, setEditing] = useState<AtletaRankingListResponseDTO | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AtletaRankingListResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // El missatge es mostra dins del diàleg (la pàgina el rep per a quan es tanqui).
  function handleChanged(text: string) {
    setMessage(text);
    onChanged(text);
  }

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  const [cercaInput, setCercaInput] = useState('');
  const cercaDebounced = useDebouncedValue(cercaInput, 300);

  const queryFilters = useMemo(
    () => ({ ...filters, cerca: cercaDebounced }),
    [filters, cercaDebounced],
  );

  const atletesQuery = useInfiniteList<AtletaRankingListResponseDTO>({
    queryKey: ['atletaRankings', 'infinite', ranking.id, queryFilters],
    endpoint: '/atletaRankings/paginated',
    params: buildAtletaRankingsApiQuery(queryFilters, ranking.id, PAGE_SIZE),
    enabled: Boolean(user),
  });

  const atletes = atletesQuery.items;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const tipusLabel = PROVA_TIPUS_LABELS[ranking.tipus as ProvaTipus] ?? ranking.tipus;
  const sexeLabel = RANKING_SEXE_LABELS[ranking.sexe as 'M' | 'F'] ?? ranking.sexe;
  const activeFilterCount = countActiveAtletaRankingsFilters(filters);

  return (
    <>
      <dialog
        ref={dialogRef}
      aria-labelledby="ranking-atletes-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="ranking-atletes-title" className="text-lg font-bold text-text">
            {ranking.nom}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {ranking.categoriaTipus} · {ranking.provaNom} · {tipusLabel} · {sexeLabel}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="min-h-11 rounded-xl bg-brand-500 px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              Afegeix un atleta
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tanca el diàleg"
            className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            Tanca
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
        {message ? (
          <p role="status" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900">
            {message}
          </p>
        ) : null}

        <CollapsibleFiltersPanel
          title="Filtres"
          activeCount={activeFilterCount}
          onClear={() => {
            setFilters(EMPTY_ATLETA_RANKINGS_FILTERS);
            setCercaInput('');
          }}
        >
          <FilterGroup title="Cerca" columns={2}>
            <FilterField
              id="atletes-filtre-cerca"
              label="Nom complet"
              hint="Busca pel nom i pels cognoms de l'atleta."
            >
              <input
                id="atletes-filtre-cerca"
                type="search"
                className={filterInputClasses}
                value={cercaInput}
                maxLength={100}
                autoComplete="off"
                placeholder=""
                onChange={(event) => setCercaInput(event.target.value)}
              />
            </FilterField>

            <FilterField id="atletes-filtre-localitat" label="Localitat">
              <input
                id="atletes-filtre-localitat"
                type="search"
                className={filterInputClasses}
                value={filters.localitat}
                maxLength={100}
                autoComplete="off"
                placeholder=""
                onChange={(event) => setFilters({ ...filters, localitat: event.target.value })}
              />
            </FilterField>
          </FilterGroup>

          <DateRangeGroup
            id="atletes-filtre-data"
            legend="Data de la marca"
            start={filters.dataMarcaInici}
            end={filters.dataMarcaFi}
            today={todayInAppTimeZone()}
            onChange={(start, end) => setFilters({ ...filters, dataMarcaInici: start, dataMarcaFi: end })}
          />
        </CollapsibleFiltersPanel>

        {atletesQuery.isLoading ? <LoadingSkeleton rows={3} label="Carregant els atletes…" /> : null}

        {atletesQuery.isError ? (
          <QueryError
            message="No s’han pogut carregar els atletes del ranking. Comprova la connexió i torna-ho a provar."
            onRetry={() => void atletesQuery.refetch()}
            isRetrying={atletesQuery.isRefetching}
          />
        ) : null}

        {atletesQuery.isSuccess && atletes.length === 0 ? (
          <EmptyState
            title="Encara no hi ha atletes en aquest ranking"
            description="Quan s'hi afegeixin marques, apareixeran aquí ordenades pel millor resultat."
          />
        ) : null}

        {atletes.length > 0 ? (
          <>
            {/* Taula (escriptori). */}
            <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
              <table className="w-full min-w-[22rem] text-left text-sm">
                <caption className="sr-only">Atletes del ranking {ranking.nom}</caption>
                <TableHeader>
                  <tr>
                    <th scope="col" className="px-5 py-3">Atleta</th>
                    <th scope="col" className="px-5 py-3">Marca</th>
                    <th scope="col" className="px-5 py-3">Data</th>
                    <th scope="col" className="px-5 py-3">Localitat</th>
                    {isAdmin ? <th scope="col" className="px-5 py-3"><span className="sr-only">Accions</span></th> : null}
                  </tr>
                </TableHeader>
                <tbody className="divide-y divide-muted">
                  {atletes.map((atleta) => (
                    <tr key={atleta.id} className="hover:bg-brand-50/60">
                      <th scope="row" className="px-5 py-4 font-semibold text-text">
                        {isAdmin ? (
                          <>
                            {atleta.numeroSoci ?? '—'}
                            <span className="block text-xs font-normal text-text-secondary">
                              {buildNom(atleta) || 'Sense nom'}
                            </span>
                          </>
                        ) : (
                          buildNom(atleta) || 'Sense nom'
                        )}
                      </th>
                      <td className="px-5 py-4 font-semibold tabular-nums text-text">
                        {atleta.marcaFormatada}
                      </td>
                      <td className="px-5 py-4 text-text-secondary">{formatDate(atleta.dataMarca)}</td>
                      <td className="px-5 py-4 text-text-secondary">{atleta.localitatMarca || '—'}</td>
                      {isAdmin ? (
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <EditIconButton
                              label={`Edita la marca de ${(atleta.numeroSoci ?? buildNom(atleta)) || 'l’atleta'}`}
                              onClick={() => setEditing(atleta)}
                            />
                            <DeleteIconButton
                              label={`Treu ${(atleta.numeroSoci ?? buildNom(atleta)) || 'l’atleta'} del ranking`}
                              onClick={() => setPendingDelete(atleta)}
                            />
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Targetes (mòbil): les mateixes dades, en columnes apilades. */}
            <ul className="space-y-3 xl:hidden">
              {atletes.map((atleta) => (
                <li key={atleta.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {isAdmin ? (
                        <p className="font-semibold text-text">{atleta.numeroSoci ?? '—'}</p>
                      ) : null}
                      <p className={isAdmin ? 'text-sm text-text-secondary' : 'font-semibold text-text'}>
                        {buildNom(atleta) || 'Sense nom'}
                      </p>
                    </div>
                    <p className="shrink-0 text-lg font-semibold tabular-nums text-text">
                      {atleta.marcaFormatada}
                    </p>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-text-secondary">Data</dt>
                      <dd className="mt-1 text-text">{formatDate(atleta.dataMarca)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-text-secondary">Localitat</dt>
                      <dd className="mt-1 text-text">{atleta.localitatMarca || '—'}</dd>
                    </div>
                  </dl>
                  {isAdmin ? (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
                      <EditIconButton
                        label={`Edita la marca de ${(atleta.numeroSoci ?? buildNom(atleta)) || 'l’atleta'}`}
                        onClick={() => setEditing(atleta)}
                      />
                      <DeleteIconButton
                        label={`Treu ${(atleta.numeroSoci ?? buildNom(atleta)) || 'l’atleta'} del ranking`}
                        onClick={() => setPendingDelete(atleta)}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>

            <InfiniteListPagination
              sentinelRef={atletesQuery.sentinelRef}
              hasNextPage={atletesQuery.hasNextPage}
              isFetchingNextPage={atletesQuery.isFetchingNextPage}
              isFetchNextPageError={atletesQuery.isFetchNextPageError}
              onLoadMore={() => void atletesQuery.fetchNextPage()}
              entity="atletes"
            />
          </>
        ) : null}
      </div>

      </dialog>

      {isAdding ? (
        <AtletaRankingDialog
          mode="create"
          ranking={ranking}
          onClose={() => setIsAdding(false)}
          onSaved={(text) => {
            setIsAdding(false);
            handleChanged(text);
            void invalidateRankingsDependents();
          }}
        />
      ) : null}

      {editing ? (
        <AtletaRankingDialog
          mode="edit"
          ranking={ranking}
          atleta={editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            handleChanged(text);
            void invalidateRankingsDependents();
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Treu l'atleta del ranking"
          message={
            <>
              <p>
                Vols treure{' '}
                <strong className="text-text">
                  {(pendingDelete.numeroSoci ?? buildNom(pendingDelete)) || 'l’atleta'}
                </strong>{' '}
                del ranking <strong className="text-text">{ranking.nom}</strong>?
              </p>
              <p className="mt-2">La marca es borrarà i no es podrà recuperar.</p>
              {deleteError ? (
                <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900">
                  {deleteError}
                </p>
              ) : null}
            </>
          }
          confirmLabel="Treu’l del ranking"
          isPending={isDeleting}
          onConfirm={() => {
            setIsDeleting(true);
            setDeleteError(null);
            void apiDelete(`/atletaRankings/${pendingDelete.id}`)
              .then(async () => {
                setPendingDelete(null);
                handleChanged('S’ha tret l’atleta del ranking.');
                await invalidateRankingsDependents();
              })
              .catch((reason) => {
                setDeleteError(
                  reason instanceof ApiError ? reason.message : 'No s’ha pogut treure l’atleta del ranking.',
                );
              })
              .finally(() => setIsDeleting(false));
          }}
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
        />
      ) : null}
    </>
  );
}
