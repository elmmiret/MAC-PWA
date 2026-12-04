import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CategoriaResponseDTO } from 'shared';
import { ApiError, apiDelete, apiGet, apiPost } from '../lib/api';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DeleteIconButton } from '../components/ui/DeleteIconButton';
import { EditIconButton } from '../components/ui/EditIconButton';
import { CategoriaDialog } from '../components/categorias/CategoriaDialog';
import { CategoriaEditDialog } from '../components/categorias/CategoriaEditDialog';
import { CategoriaAtletesDialog } from '../components/categorias/CategoriaAtletesDialog';
import { DiesActivitatBadges } from '../components/categorias/DiesActivitatBadges';
import { formatTime } from '../lib/format';
import { useAuth } from '../hooks/useAuth';

// Botones de mantenimiento: secundarios respecto al de crear categoría.
const secondaryButtonClasses = 'min-h-11 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-wait disabled:opacity-60';

export function CategoriesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCategoria, setEditingCategoria] = useState<CategoriaResponseDTO | null>(null);
  const [atletesCategoria, setAtletesCategoria] = useState<CategoriaResponseDTO | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CategoriaResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isUpdatingYears, setIsUpdatingYears] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  // Clave de la caché de categorías: la comparten esta página y el desplegable de
  // categorías de QuotesConfigPage, así que invalidarla refresca las dos.
  const categoriesQueryKey = ['categories', user?.id] as const;

  const { data, isLoading, isError, isRefetching, refetch } = useQuery({
    queryKey: categoriesQueryKey,
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: Boolean(user),
  });

  function handleCreated(categoria: CategoriaResponseDTO) {
    setIsCreateOpen(false);
    setSuccess(`La categoria «${categoria.tipus}» s’ha creat.`);

    // La misma clave usa la página de quotes para su desplegable de categorías,
    // así que invalidarla también lo refresca allí.
    void queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
  }

  function handleUpdated(categoria: CategoriaResponseDTO) {
    setEditingCategoria(null);
    setSuccess(`La categoria «${categoria.tipus}» s’ha actualitzat.`);
    void queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;

    const categoria = pendingDelete;
    setIsDeleting(true);
    setActionError(null);

    try {
      await apiDelete<void>(`/categories/${categoria.id}`);

      // La categoría desaparece de la lista al instante (actualización optimista de la
      // caché) y después se vuelve a pedir al servidor para confirmar el cambio.
      queryClient.setQueryData<CategoriaResponseDTO[]>(categoriesQueryKey, (current) =>
        current?.filter((c) => c.id !== categoria.id),
      );

      setPendingDelete(null);
      setSuccess(
        categoria.usuaris.length > 0
          ? `La categoria «${categoria.tipus}» s’ha eliminat correctament. Els seus ${categoria.usuaris.length} usuaris s’han quedat sense categoria.`
          : `La categoria «${categoria.tipus}» s’ha eliminat correctament.`,
      );

      await queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
    } catch (reason) {
      setPendingDelete(null);
      setActionError(reason instanceof ApiError ? reason.message : 'No s’ha pogut eliminar la categoria.');

      // Si el borrado no se ha hecho, la lista se vuelve a pedir para que la categoría
      // siga visible (el borrado optimista solo se aplica cuando la petición va bien).
      await queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
    } finally {
      setIsDeleting(false);
    }
  }

  // El borrado se bloquea si la categoría tiene cuotas configuradas o rankings
  // (las claves foráneas son ON DELETE RESTRICT).
  function renderDeleteMessage(categoria: CategoriaResponseDTO) {
    const usuaris = categoria.usuaris.length;
    const quotes = categoria.quotaConfigs.length;
    const rankings = categoria.rankings.length;

    return (
      <>
        <p>
          La categoria <strong className="text-text">«{categoria.tipus}»</strong> s’eliminarà permanentment.
          Aquesta acció no es pot desfer.
        </p>

        {usuaris > 0 ? (
          <p className="mt-2">
            Els <strong className="text-text">{usuaris} {usuaris === 1 ? 'usuari' : 'usuaris'}</strong> que tenen
            aquesta categoria <strong className="text-text">es quedaran sense categoria</strong>. Si prems «Assigna
            les categories als usuaris», només se’ls assignarà una categoria oficial si la seva edat hi encaixa; els
            que no encaixin en cap es quedaran sense categoria i els hauràs d’assignar a mà.
          </p>
        ) : null}

        {quotes > 0 || rankings > 0 ? (
          <p className="mt-2 font-medium text-red-700">
            Aquesta categoria no es pot eliminar perquè té{' '}
            {[
              quotes > 0 ? `${quotes} ${quotes === 1 ? 'quota configurada' : 'quotes configurades'}` : null,
              rankings > 0 ? `${rankings} ${rankings === 1 ? 'ranking associat' : 'rankings associats'}` : null,
            ].filter(Boolean).join(' i ')}. Cal eliminar-los primer.
          </p>
        ) : null}
      </>
    );
  }

  // Recalcula los años de nacimiento de las categorías oficiales según el año actual.
  async function handleUpdateAnyNaixement() {
    setIsUpdatingYears(true);
    setActionError(null);
    setSuccess(null);

    try {
      const response = await apiPost<{ updated: boolean; message: string; categories: CategoriaResponseDTO[] }>(
        '/categories/updateAnyNaixement',
        {},
      );
      setSuccess(response.message);
      await queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
    } catch (reason) {
      setActionError(
        reason instanceof ApiError ? reason.message : 'No s’han pogut actualitzar els anys de naixement.',
      );
    } finally {
      setIsUpdatingYears(false);
    }
  }

  // Asigna a cada usuario la categoría oficial que le corresponde por edad.
  async function handleAssignCategories() {
    setIsAssigning(true);
    setActionError(null);
    setSuccess(null);

    try {
      const response = await apiPost<{ message: string; updated: number }>('/categories/assignCategoriesToUsers', {});
      setSuccess(
        response.updated === 0
          ? 'Cap usuari ha hagut de canviar de categoria.'
          : `${response.updated} ${response.updated === 1 ? 'usuari ha canviat' : 'usuaris han canviat'} de categoria.`,
      );
      // El contador de usuarios de cada categoría cambia.
      await queryClient.invalidateQueries({ queryKey: categoriesQueryKey });
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : 'No s’han pogut assignar les categories.');
    } finally {
      setIsAssigning(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Categories</h1>
          <p className="mt-1 text-sm text-text-secondary">Consulta les categories i els seus horaris d’activitat.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleUpdateAnyNaixement()}
            disabled={isUpdatingYears || isAssigning}
            title="Recalcula els anys de naixement de les categories oficials (Sub 8 … Màster) segons l’any actual."
            className={secondaryButtonClasses}
          >
            {isUpdatingYears ? 'Actualitzant…' : 'Actualitza els anys de naixement'}
          </button>
          <button
            type="button"
            onClick={() => void handleAssignCategories()}
            disabled={isUpdatingYears || isAssigning}
            title="Assigna a cada usuari la categoria oficial que li correspon per edat. Els usuaris d’una categoria no oficial no es toquen."
            className={secondaryButtonClasses}
          >
            {isAssigning ? 'Assignant…' : 'Assigna les categories als usuaris'}
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            Nova Categoria
          </button>
        </div>
      </header>

      {success ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900"
        >
          <span className="min-w-0 flex-1">{success}</span>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label="Tanca el missatge"
            className="min-h-11 min-w-11 rounded-lg text-xl leading-none text-green-800 transition-colors hover:bg-green-100"
          >
            ×
          </button>
        </div>
      ) : null}

      {actionError ? <QueryError message={actionError} onRetry={() => setActionError(null)} /> : null}

      {isLoading && <LoadingSkeleton label="Carregant les categories…" />}
      {isError && (
        <QueryError
          message="No s'han pogut carregar les categories. Comprova la connexió i torna-ho a provar."
          onRetry={() => void refetch()}
          isRetrying={isRefetching}
        />
      )}

      {data?.length === 0 && (
        <EmptyState title="No hi ha categories" description="Quan s’afegeixin categories al club, apareixeran en aquesta llista." />
      )}

      {data && data.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface md:block">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <caption className="sr-only">Categories del club</caption>
              <thead className="bg-brand-50 text-xs font-semibold text-brand-800">
                <tr>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Edita</span>
                  </th>
                  <th scope="col" className="px-5 py-3">Categoria</th>
                  <th scope="col" className="px-5 py-3">Anys de naixement</th>
                  <th scope="col" className="px-5 py-3">Dies</th>
                  <th scope="col" className="px-5 py-3">Horari</th>
                  <th scope="col" className="px-5 py-3">Usuaris</th>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Elimina</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {data.map((categoria) => (
                  <tr
                    key={categoria.id}
                    // Toda la fila abre el modal de atletas. Los botones de editar y
                    // eliminar detienen la propagación para no abrirlo por error.
                    onClick={() => setAtletesCategoria(categoria)}
                    className="cursor-pointer hover:bg-brand-50/60"
                  >
                    <td className="px-2 py-4" onClick={(event) => event.stopPropagation()}>
                      <EditIconButton
                        label={`Edita la categoria ${categoria.tipus}`}
                        onClick={() => setEditingCategoria(categoria)}
                      />
                    </td>
                    <th scope="row" className="px-5 py-4 font-semibold text-text">{categoria.tipus}</th>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{categoria.anyNaixement.join(', ') || '—'}</td>
                    <td className="px-5 py-4">
                      <DiesActivitatBadges value={categoria.diesActivitat} />
                    </td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">
                      {categoria.horaEntrada && categoria.horaSortida ? `${formatTime(categoria.horaEntrada)}–${formatTime(categoria.horaSortida)}` : '—'}
                    </td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">
                      {/* Botón real (accesible con teclado) para la misma acción que la fila. */}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setAtletesCategoria(categoria);
                        }}
                        aria-label={`Mostra els atletes de ${categoria.tipus}`}
                        title={`Mostra els atletes de ${categoria.tipus}`}
                        className="min-h-11 w-full rounded-xl px-2 text-left tabular-nums transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        {categoria.usuaris.length}
                      </button>
                    </td>
                    <td className="px-2 py-4" onClick={(event) => event.stopPropagation()}>
                      <DeleteIconButton
                        label={`Elimina la categoria ${categoria.tipus}`}
                        onClick={() => setPendingDelete(categoria)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.map((categoria) => (
              <li
                key={categoria.id}
                onClick={() => setAtletesCategoria(categoria)}
                className="cursor-pointer rounded-2xl border border-brand-100 bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words font-semibold text-text">{categoria.tipus}</h2>
                  <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
                    <EditIconButton
                      label={`Edita la categoria ${categoria.tipus}`}
                      onClick={() => setEditingCategoria(categoria)}
                    />
                    <DeleteIconButton
                      label={`Elimina la categoria ${categoria.tipus}`}
                      onClick={() => setPendingDelete(categoria)}
                    />
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Anys de naixement</dt>
                    <dd className="mt-1 tabular-nums text-text">{categoria.anyNaixement.join(', ') || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Usuaris</dt>
                    <dd className="mt-1 tabular-nums text-text">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setAtletesCategoria(categoria);
                        }}
                        aria-label={`Mostra els atletes de ${categoria.tipus}`}
                        title={`Mostra els atletes de ${categoria.tipus}`}
                        className="min-h-11 w-full rounded-xl px-2 text-left tabular-nums transition-colors hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-accent-500"
                      >
                        {categoria.usuaris.length}
                      </button>
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-text-secondary">Dies i horari</dt>
                    <dd className="mt-1 space-y-2">
                      <DiesActivitatBadges value={categoria.diesActivitat} />
                      {categoria.horaEntrada && categoria.horaSortida ? (
                        <span className="block text-text">{`${formatTime(categoria.horaEntrada)}–${formatTime(categoria.horaSortida)}`}</span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      {isCreateOpen ? (
        <CategoriaDialog
          existingTipus={data?.map((categoria) => categoria.tipus) ?? []}
          onClose={() => setIsCreateOpen(false)}
          onCreated={handleCreated}
        />
      ) : null}

      {editingCategoria ? (
        <CategoriaEditDialog
          categoria={editingCategoria}
          onClose={() => setEditingCategoria(null)}
          onUpdated={handleUpdated}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Eliminar la categoria"
          message={renderDeleteMessage(pendingDelete)}
          confirmLabel="Elimina la categoria"
          cancelLabel="Cancel·la"
          isPending={isDeleting}
          destructive
          confirmDisabled={pendingDelete.quotaConfigs.length > 0 || pendingDelete.rankings.length > 0}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {atletesCategoria ? (
        <CategoriaAtletesDialog
          categoria={atletesCategoria}
          onClose={() => setAtletesCategoria(null)}
        />
      ) : null}
    </div>
  );
}
