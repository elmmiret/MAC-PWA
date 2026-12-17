import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { CategoriaResponseDTO, QuotaConfigResponseDTO, TipusSequencia } from 'shared';
import { ApiError, apiPost } from '../../lib/api';
import { QUOTA_TIPUS, QUOTA_TIPUS_LABELS } from '../../lib/quota-config-filters';
import { TIPUS_SEQUENCIA, TIPUS_SEQUENCIA_LABELS } from '../../lib/sepa';

interface QuotaConfigDialogProps {
  categories: CategoriaResponseDTO[];
  onClose: () => void;
  onCreated: (quota: QuotaConfigResponseDTO) => void;
}

interface FormValues {
  nom: string;
  tipus: string;
  preuBase: string;
  categoriaId: string;
  tipusSequenciaDefecte: TipusSequencia;
}

const EMPTY_VALUES: FormValues = {
  nom: '',
  tipus: QUOTA_TIPUS[0],
  preuBase: '',
  categoriaId: '',
  tipusSequenciaDefecte: 'RCUR',
};

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function QuotaConfigDialog({ categories, onClose, onCreated }: QuotaConfigDialogProps) {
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
    const nom = current.nom.trim();
    if (!nom) return 'El nom de la quota és obligatori.';
    if (nom.length > 120) return 'El nom és massa llarg (màxim 120 caràcters).';

    if (current.preuBase.trim() === '') return 'Indica un import vàlid.';
    const preu = Number(current.preuBase);
    if (!Number.isFinite(preu)) return 'Indica un import vàlid.';
    if (preu < 0) return 'L’import ha de ser igual o superior a zero.';

    if (!current.categoriaId) return 'Selecciona una categoria.';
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
      const quota = await apiPost<QuotaConfigResponseDTO>('/quotaConfigs/create', {
        nom: values.nom.trim(),
        tipus: values.tipus,
        preuBase: Number(values.preuBase),
        categoriaId: values.categoriaId,
        tipusSequenciaDefecte: values.tipusSequenciaDefecte,
      });
      onCreated(quota);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut crear la quota.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="quota-config-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <h2 id="quota-config-dialog-title" className="text-lg font-semibold text-text">Nova Quota</h2>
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
            <label className={labelClasses} htmlFor="quota-config-nom">Nom</label>
            <input
              id="quota-config-nom"
              type="text"
              className={inputClasses}
              value={values.nom}
              maxLength={120}
              autoComplete="off"
              required
              placeholder="Configuració Quota Llicència SUB_20"
              onChange={(event) => update({ nom: event.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="quota-config-tipus">Tipus</label>
              <select
                id="quota-config-tipus"
                className={inputClasses}
                value={values.tipus}
                onChange={(event) => update({ tipus: event.target.value })}
              >
                {QUOTA_TIPUS.map((tipus) => (
                  <option key={tipus} value={tipus}>{QUOTA_TIPUS_LABELS[tipus]}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClasses} htmlFor="quota-config-preu">Import</label>
              <input
                id="quota-config-preu"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                className={inputClasses}
                value={values.preuBase}
                placeholder="40.00"
                onChange={(event) => update({ preuBase: event.target.value })}
              />
            </div>
          </div>

          <div>
            <label className={labelClasses} htmlFor="quota-config-sequencia">Seqüència de pagament</label>
            <select
              id="quota-config-sequencia"
              className={inputClasses}
              value={values.tipusSequenciaDefecte}
              onChange={(event) => update({ tipusSequenciaDefecte: event.target.value as TipusSequencia })}
            >
              {TIPUS_SEQUENCIA.map((valor) => (
                <option key={valor} value={valor}>{TIPUS_SEQUENCIA_LABELS[valor]}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-text-secondary">
              És el camp SeqTp del fitxer SEPA: les quotes periòdiques són RCUR i les puntuals, OOFF.
            </p>
          </div>

          <div>
            <label className={labelClasses} htmlFor="quota-config-categoria">Categoria</label>
            <select
              id="quota-config-categoria"
              className={inputClasses}
              value={values.categoriaId}
              required
              onChange={(event) => update({ categoriaId: event.target.value })}
            >
              <option value="">Selecciona una categoria</option>
              {categories.map((categoria) => (
                <option key={categoria.id} value={categoria.id}>{categoria.tipus}</option>
              ))}
            </select>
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
            {isSaving ? 'Creant…' : 'Crea la quota'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
