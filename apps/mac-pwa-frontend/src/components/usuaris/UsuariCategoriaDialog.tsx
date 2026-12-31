import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { CategoriaResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';

export type UsuariCategoriaDialogMode = 'assign' | 'unset';

interface UsuariCategoriaDialogProps {
  // "assign": tria la categoria que es vol posar als usuaris seleccionats.
  // "unset": tria la categoria que s'ha de treure (per això hi ha diverses).
  mode: UsuariCategoriaDialogMode;
  // Usuaris seleccionats: són els que s'envien al backend.
  usuaris: UsuariResponseDTO[];
  // Categories del club.
  categories: CategoriaResponseDTO[];
  onClose: () => void;
  onApplied: (message: string) => void;
}

const inputClasses = 'w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400';

/**
 * Diàleg per assignar o treure la categoria dels usuaris seleccionats.
 *
 * En mode "assign" es tria quina categoria es posa. En mode "unset" es tria
 * quina categoria es treu: només s'obre quan els usuaris seleccionats tenen
 * més d'una categoria diferent.
 */
export function UsuariCategoriaDialog({
  mode,
  usuaris,
  categories,
  onClose,
  onApplied,
}: UsuariCategoriaDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [categoriaId, setCategoriaId] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // En mode "unset" només es poden treure les categories que tenen els usuaris
  // seleccionats.
  const categoriesInSelection = useMemo(() => {
    const ids = new Set(
      usuaris.map((usuari) => usuari.categoriaId).filter((id): id is string => Boolean(id)),
    );
    return categories.filter((categoria) => ids.has(categoria.id));
  }, [usuaris, categories]);

  const options = mode === 'assign' ? categories : categoriesInSelection;

  // Nombre d'usuaris afectats: en "unset" només els que tenen la categoria triada.
  const affectedCount = useMemo(() => {
    if (mode === 'assign') return usuaris.length;
    return usuaris.filter((usuari) => usuari.categoriaId === categoriaId).length;
  }, [mode, usuaris, categoriaId]);

  const selectedCategory = options.find((categoria) => categoria.id === categoriaId) ?? null;

  const mutation = useMutation({
    mutationFn: (id: string) =>
      apiPatch<CategoriaResponseDTO>(
        `/categories/${mode === 'assign' ? 'set' : 'unset'}/${id}`,
        { usuariIds: usuaris.map((usuari) => usuari.id) },
      ),
    onSuccess: () => {
      if (mode === 'assign') {
        onApplied(
          `S’ha assignat la categoria «${selectedCategory?.tipus ?? ''}» a ${usuaris.length} ${
            usuaris.length === 1 ? 'usuari' : 'usuaris'
          }.`,
        );
        return;
      }

      onApplied(
        `${affectedCount} ${affectedCount === 1 ? 'usuari s’ha quedat' : 'usuaris s’han quedat'} sense categoria.`,
      );
    },
  });

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleApply() {
    if (!categoriaId) return;
    mutation.mutate(categoriaId);
  }

  const errorMessage = mutation.error instanceof ApiError
    ? mutation.error.message
    : mutation.isError
      ? mode === 'assign'
        ? 'No s’ha pogut assignar la categoria. Torna-ho a provar.'
        : 'No s’ha pogut treure la categoria. Torna-ho a provar.'
      : null;

  const isAssign = mode === 'assign';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="usuari-categoria-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4">
        <div className="min-w-0">
          <h2 id="usuari-categoria-dialog-title" className="text-lg font-semibold text-text">
            {isAssign ? 'Assigna una categoria' : 'Treu la categoria'}
          </h2>
          <p className="text-sm text-text-secondary">
            {isAssign
              ? `S’aplicarà a ${usuaris.length} ${usuaris.length === 1 ? 'usuari seleccionat' : 'usuaris seleccionats'}.`
              : 'Tria la categoria que s’ha de treure als usuaris seleccionats.'}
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

      <div className="min-h-0 space-y-5 overflow-y-auto p-5">
        <div>
          <label htmlFor="usuari-categoria-select" className="mb-1.5 block text-sm font-medium text-text">
            {isAssign ? 'Categoria *' : 'Categoria a treure *'}
          </label>
          <select
            id="usuari-categoria-select"
            required
            autoFocus
            value={categoriaId}
            onChange={(event) => setCategoriaId(event.target.value)}
            className={inputClasses}
          >
            <option value="">Tria una categoria</option>
            {options.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
            ))}
          </select>
        </div>

        {errorMessage ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
            {errorMessage}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-muted pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={mutation.isPending || !categoriaId || (!isAssign && affectedCount === 0)}
            aria-busy={mutation.isPending}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {mutation.isPending
              ? isAssign ? 'Assignant…' : 'Treuant…'
              : isAssign ? 'Assigna la categoria' : 'Treu la categoria'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
