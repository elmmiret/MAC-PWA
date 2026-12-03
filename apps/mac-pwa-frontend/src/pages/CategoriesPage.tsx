import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CategoriaResponseDTO } from 'shared';
import { apiGet } from '../lib/api';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { EditIconButton } from '../components/ui/EditIconButton';
import { CategoriaDialog } from '../components/categorias/CategoriaDialog';
import { CategoriaEditDialog } from '../components/categorias/CategoriaEditDialog';
import { formatTime } from '../lib/format';
import { useAuth } from '../hooks/useAuth';

export function CategoriesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCategoria, setEditingCategoria] = useState<CategoriaResponseDTO | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const { data, isLoading, isError, isRefetching, refetch } = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: Boolean(user),
  });

  function handleCreated(categoria: CategoriaResponseDTO) {
    setIsCreateOpen(false);
    setSuccess(`La categoria «${categoria.tipus}» s’ha creat.`);

    // La misma clave usa la página de quotes para su desplegable de categorías,
    // así que invalidarla también lo refresca allí.
    void queryClient.invalidateQueries({ queryKey: ['categories', user?.id] });
  }

  function handleUpdated(categoria: CategoriaResponseDTO) {
    setEditingCategoria(null);
    setSuccess(`La categoria «${categoria.tipus}» s’ha actualitzat.`);
    void queryClient.invalidateQueries({ queryKey: ['categories', user?.id] });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Categories</h1>
          <p className="mt-1 text-sm text-text-secondary">Consulta les categories i els seus horaris d’activitat.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <span aria-hidden="true" className="text-lg leading-none">+</span>
          Nova Categoria
        </button>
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
            <table className="w-full min-w-[48rem] text-left text-sm">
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
                </tr>
              </thead>
              <tbody className="divide-y divide-muted">
                {data.map((categoria) => (
                  <tr key={categoria.id} className="hover:bg-brand-50/60">
                    <td className="px-2 py-4">
                      <EditIconButton
                        label={`Edita la categoria ${categoria.tipus}`}
                        onClick={() => setEditingCategoria(categoria)}
                      />
                    </td>
                    <th scope="row" className="px-5 py-4 font-semibold text-text">{categoria.tipus}</th>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{categoria.anyNaixement.join(', ') || '—'}</td>
                    <td className="px-5 py-4 text-text-secondary">{categoria.diesActivitat.join(', ') || '—'}</td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">
                      {categoria.horaEntrada && categoria.horaSortida ? `${formatTime(categoria.horaEntrada)}–${formatTime(categoria.horaSortida)}` : '—'}
                    </td>
                    <td className="px-5 py-4 tabular-nums text-text-secondary">{categoria.usuaris.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.map((categoria) => (
              <li key={categoria.id} className="rounded-2xl border border-brand-100 bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words font-semibold text-text">{categoria.tipus}</h2>
                  <EditIconButton
                    label={`Edita la categoria ${categoria.tipus}`}
                    onClick={() => setEditingCategoria(categoria)}
                  />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Anys de naixement</dt>
                    <dd className="mt-1 tabular-nums text-text">{categoria.anyNaixement.join(', ') || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-text-secondary">Usuaris</dt>
                    <dd className="mt-1 tabular-nums text-text">{categoria.usuaris.length}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-text-secondary">Dies i horari</dt>
                    <dd className="mt-1 break-words text-text">
                      {categoria.diesActivitat.join(', ') || 'Sense dies definits'}
                      {categoria.horaEntrada && categoria.horaSortida ? ` · ${formatTime(categoria.horaEntrada)}–${formatTime(categoria.horaSortida)}` : ''}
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
    </div>
  );
}
