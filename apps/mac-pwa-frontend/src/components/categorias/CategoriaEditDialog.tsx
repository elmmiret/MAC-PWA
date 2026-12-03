import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { CategoriaResponseDTO } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { getCategoriaTipusLabel } from '../../lib/categorias';
import { DiesActivitatSelector } from './DiesActivitatSelector';

interface CategoriaEditDialogProps {
  categoria: CategoriaResponseDTO;
  onClose: () => void;
  onUpdated: (categoria: CategoriaResponseDTO) => void;
}

const MAX_DETALLS_LENGTH = 500;

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function CategoriaEditDialog({ categoria, onClose, onUpdated }: CategoriaEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [diesActivitat, setDiesActivitat] = useState<string[]>(categoria.diesActivitat);
  // El backend devuelve HH:mm:ss y el input type="time" necesita HH:mm.
  const [horaEntrada, setHoraEntrada] = useState(categoria.horaEntrada ? formatTime(categoria.horaEntrada) : '');
  const [horaSortida, setHoraSortida] = useState(categoria.horaSortida ? formatTime(categoria.horaSortida) : '');
  const [detalls, setDetalls] = useState(categoria.detalls ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSaving) onClose();
  }

  function clearError() {
    setError(null);
  }

  function validate(): string | null {
    // Las dos horas o ninguna: la tabla solo muestra el horario si están las dos.
    const teEntrada = horaEntrada !== '';
    const teSortida = horaSortida !== '';
    if (teEntrada !== teSortida) return 'Indica les dues hores (entrada i sortida) o cap de les dues.';
    if (teEntrada && horaEntrada > horaSortida) {
      return 'L’hora d’entrada ha de ser anterior o igual a l’hora de sortida.';
    }

    if (detalls.length > MAX_DETALLS_LENGTH) {
      return `Els detalls són massa llargs (màxim ${MAX_DETALLS_LENGTH} caràcters).`;
    }

    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const updated = await apiPatch<CategoriaResponseDTO>(`/categories/edit/${categoria.id}`, {
        diesActivitat,
        horaEntrada: horaEntrada || null,
        horaSortida: horaSortida || null,
        detalls: detalls.trim() || null,
      });
      onUpdated(updated);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut actualitzar la categoria.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="categoria-edit-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="categoria-edit-dialog-title" className="text-lg font-semibold text-text">Edita la categoria</h2>
          <p className="mt-0.5 truncate text-sm text-text-secondary">
            {getCategoriaTipusLabel(categoria.tipus)} · el tipus no es pot canviar
          </p>
        </div>
        <button
          type="button"
          aria-label="Tanca la finestra"
          onClick={onClose}
          disabled={isSaving}
          className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
        >
          ×
        </button>
      </header>

      <form onSubmit={(event) => void handleSubmit(event)} className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="space-y-4 p-5 sm:p-6">
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          ) : null}

          <div>
            <span id="categoria-edit-dies-label" className={labelClasses}>Dies d’activitat</span>
            <DiesActivitatSelector
              value={diesActivitat}
              onChange={(dies) => {
                setDiesActivitat(dies);
                clearError();
              }}
              labelId="categoria-edit-dies-label"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="categoria-edit-hora-entrada">Hora d’entrada</label>
              <input
                id="categoria-edit-hora-entrada"
                type="time"
                className={inputClasses}
                value={horaEntrada}
                onChange={(event) => {
                  setHoraEntrada(event.target.value);
                  clearError();
                }}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="categoria-edit-hora-sortida">Hora de sortida</label>
              <input
                id="categoria-edit-hora-sortida"
                type="time"
                className={inputClasses}
                value={horaSortida}
                onChange={(event) => {
                  setHoraSortida(event.target.value);
                  clearError();
                }}
              />
            </div>
          </div>

          <div>
            <label className={labelClasses} htmlFor="categoria-edit-detalls">Detalls</label>
            <textarea
              id="categoria-edit-detalls"
              rows={3}
              maxLength={MAX_DETALLS_LENGTH}
              className={`${inputClasses} resize-y`}
              value={detalls}
              onChange={(event) => {
                setDetalls(event.target.value);
                clearError();
              }}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            Cancel·la
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60"
          >
            {isSaving ? 'Desant…' : 'Desa els canvis'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
