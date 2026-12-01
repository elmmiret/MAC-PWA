import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { CategoriaResponseDTO, UsuariResponseDTO } from 'shared';
import { apiGet } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { getUsuariDisplayName } from '../lib/usuari';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { UsuariAvatar } from '../components/usuaris/UsuariAvatar';
import { UsuariDialog } from '../components/usuaris/UsuariDialog';

interface SelectedUsuari {
  usuari: UsuariResponseDTO;
  mode: 'view' | 'edit';
}

export function UsuarisPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<SelectedUsuari | null>(null);
  const [usuarisQuery, categoriesQuery] = useQueries({
    queries: [
      {
        queryKey: ['usuaris', user?.id],
        queryFn: () => apiGet<UsuariResponseDTO[]>('/usuaris/allUsuaris'),
        enabled: user?.admin === true,
      },
      {
        queryKey: ['categories', user?.id],
        queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
        enabled: user?.admin === true,
      },
    ],
  });

  const categoriesById = useMemo(
    () => new Map((categoriesQuery.data ?? []).map((categoria) => [categoria.id, categoria.tipus])),
    [categoriesQuery.data],
  );

  function getCategoryName(usuari: UsuariResponseDTO): string {
    if (!usuari.categoriaId) return 'Sense categoria';
    return categoriesById.get(usuari.categoriaId) ?? 'Categoria no disponible';
  }

  function handleUpdated(updatedUsuari: UsuariResponseDTO) {
    queryClient.setQueryData<UsuariResponseDTO[]>(['usuaris', user?.id], (current) =>
      current?.map((usuari) => usuari.id === updatedUsuari.id ? updatedUsuari : usuari),
    );
    setSelected((current) => current?.usuari.id === updatedUsuari.id
      ? { ...current, usuari: updatedUsuari }
      : current,
    );
  }

  const isLoading = usuarisQuery.isLoading || categoriesQuery.isLoading;
  const isError = usuarisQuery.isError || categoriesQuery.isError;
  const isRefetching = usuarisQuery.isRefetching || categoriesQuery.isRefetching;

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
          {usuarisQuery.data ? `${usuarisQuery.data.length} usuaris no administradors` : 'Gestiona les dades dels usuaris del club.'}
        </p>
      </header>

      {isLoading ? <LoadingSkeleton rows={5} label="Carregant els usuaris i les categories…" /> : null}
      {isError ? (
        <QueryError
          message="No s’han pogut carregar els usuaris o les categories. Comprova la connexió i torna-ho a provar."
          onRetry={() => {
            void Promise.all([usuarisQuery.refetch(), categoriesQuery.refetch()]);
          }}
          isRetrying={isRefetching}
        />
      ) : null}

      {usuarisQuery.data?.length === 0 && !isError ? (
        <EmptyState title="No hi ha usuaris per mostrar" description="Els usuaris no administradors apareixeran aquí quan estiguin registrats." />
      ) : null}

      {usuarisQuery.data && usuarisQuery.data.length > 0 && !isError ? (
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
                {usuarisQuery.data.map((usuari) => {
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
            {usuarisQuery.data.map((usuari) => {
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
                        <span className="mt-1 block break-words text-xs text-text-secondary">{getCategoryName(usuari)}</span>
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
