import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { CategoriaResponseDTO } from 'shared';
import { ApiError, apiPost } from '../../lib/api';
import { CATEGORIA_TIPUS, getCategoriaTipusLabel } from '../../lib/categorias';
import { DiesActivitatSelector } from './DiesActivitatSelector';

interface CategoriaDialogProps {
  // Tipus que ya existen: no se pueden volver a elegir porque son únicos en la base de datos.
  existingTipus: string[];
  onClose: () => void;
  onCreated: (categoria: CategoriaResponseDTO) => void;
}

interface FormValues {
  tipus: string;
  diesActivitat: string[];
  horaEntrada: string;
  horaSortida: string;
  detalls: string;
}

const EMPTY_VALUES: FormValues = {
  tipus: '',
  diesActivitat: [],
  horaEntrada: '',
  horaSortida: '',
  detalls: '',
};

const MAX_DETALLS_LENGTH = 500;

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function CategoriaDialog({ existingTipus, onClose, onCreated }: CategoriaDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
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

  function update(patch: Partial<FormValues>) {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  }

  function validate(current: FormValues): string | null {
    if (!current.tipus) return 'Selecciona un tipus de categoria.';
    if (existingTipus.includes(current.tipus)) return 'Ja existeix una categoria amb aquest tipus.';

    // Las dos horas o ninguna: la tabla solo muestra el horario si están las dos.
    const teEntrada = current.horaEntrada !== '';
    const teSortida = current.horaSortida !== '';
    if (teEntrada !== teSortida) return 'Indica les dues hores (entrada i sortida) o cap de les dues.';
    if (teEntrada && current.horaEntrada > current.horaSortida) {
      return 'L’hora d’entrada ha de ser anterior o igual a l’hora de sortida.';
    }

    if (current.detalls.length > MAX_DETALLS_LENGTH) {
      return `Els detalls són massa llargs (màxim ${MAX_DETALLS_LENGTH} caràcters).`;
    }

    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationError = validate(values);
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const categoria = await apiPost<CategoriaResponseDTO>('/categories/create', {
        tipus: values.tipus,
        diesActivitat: values.diesActivitat,
        horaEntrada: values.horaEntrada || null,
        horaSortida: values.horaSortida || null,
        detalls: values.detalls.trim() || null,
      });
      onCreated(categoria);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut crear la categoria.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="categoria-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="categoria-dialog-title" className="text-lg font-semibold text-text">Nova Categoria</h2>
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
            <label className={labelClasses} htmlFor="categoria-tipus">Tipus de categoria</label>
            <select
              id="categoria-tipus"
              className={inputClasses}
              value={values.tipus}
              required
              onChange={(event) => update({ tipus: event.target.value })}
            >
              <option value="">Selecciona un tipus</option>
              {CATEGORIA_TIPUS.map((tipus) => {
                const jaExisteix = existingTipus.includes(tipus);
                return (
                  <option key={tipus} value={tipus} disabled={jaExisteix}>
                    {getCategoriaTipusLabel(tipus)}{jaExisteix ? ' (ja existeix)' : ''}
                  </option>
                );
              })}
            </select>
            <p className="mt-1.5 text-xs text-text-secondary">
              Els anys de naixement es calculen automàticament per a les categories oficials (Sub 8 … Màster).
            </p>
          </div>

          <div>
            <span id="categoria-dies-label" className={labelClasses}>Dies d’activitat</span>
            <DiesActivitatSelector
              value={values.diesActivitat}
              onChange={(dies) => update({ diesActivitat: dies })}
              labelId="categoria-dies-label"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="categoria-hora-entrada">Hora d’entrada</label>
              <input
                id="categoria-hora-entrada"
                type="time"
                className={inputClasses}
                value={values.horaEntrada}
                onChange={(event) => update({ horaEntrada: event.target.value })}
              />
            </div>

            <div>
              <label className={labelClasses} htmlFor="categoria-hora-sortida">Hora de sortida</label>
              <input
                id="categoria-hora-sortida"
                type="time"
                className={inputClasses}
                value={values.horaSortida}
                onChange={(event) => update({ horaSortida: event.target.value })}
              />
            </div>
          </div>

          <div>
            <label className={labelClasses} htmlFor="categoria-detalls">Detalls</label>
            <textarea
              id="categoria-detalls"
              rows={3}
              maxLength={MAX_DETALLS_LENGTH}
              className={`${inputClasses} resize-y`}
              value={values.detalls}
              placeholder="Entrenaments a la pista coberta…"
              onChange={(event) => update({ detalls: event.target.value })}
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
            {isSaving ? 'Creant…' : 'Crea la categoria'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
