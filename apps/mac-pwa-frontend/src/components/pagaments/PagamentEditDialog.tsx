import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { MetodePagament, PagamentListResponseDTO } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';
import { METODE_PAGAMENT_OPTIONS } from '../../lib/pagaments-filters';
import { formatCurrency } from '../../lib/format';

// Els camps del pagament que necessita el formulari d'edició. Serveixen tant el
// pagament del llistat com el del detall (són el mateix pagament).
interface PagamentEditable {
  id: string;
  preu: number;
  metodePagament: string;
  usuariNumeroSoci: string | null;
  usuariEmail: string;
  quotaConfigNom: string;
}

interface PagamentEditDialogProps {
  pagament: PagamentEditable;
  onClose: () => void;
  // Avisa la pàgina del pagament actualitzat.
  onSaved: (pagament: PagamentListResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function PagamentEditDialog({ pagament, onClose, onSaved }: PagamentEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [preu, setPreu] = useState(String(pagament.preu));
  const [metodePagament, setMetodePagament] = useState<MetodePagament>(pagament.metodePagament as MetodePagament);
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

  const preuNumero = Number(preu);
  const preuInvalid = !Number.isFinite(preuNumero) || preuNumero <= 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (preuInvalid) return;

    setIsSaving(true);
    setError(null);

    try {
      const actualitzat = await apiPatch<PagamentListResponseDTO>(`/pagaments/${pagament.id}`, {
        preu: preuNumero,
        metodePagament,
      });
      onSaved(actualitzat);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut editar el pagament.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pagament-edit-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="pagament-edit-dialog-title" className="text-lg font-semibold text-text">Edita el pagament</h2>
          <p className="mt-0.5 truncate text-xs text-text-secondary">
            {pagament.usuariNumeroSoci ?? pagament.usuariEmail} · {pagament.quotaConfigNom}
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
            <label className={labelClasses} htmlFor="pagament-edit-preu">Import</label>
            <input
              id="pagament-edit-preu"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              required
              aria-invalid={preuInvalid}
              className={inputClasses}
              value={preu}
              onChange={(event) => setPreu(event.target.value)}
            />
            <p className="mt-1.5 text-xs text-text-secondary">
              Import actual: {formatCurrency(pagament.preu)}
            </p>
          </div>

          <div>
            <label className={labelClasses} htmlFor="pagament-edit-metode">Mètode de pagament</label>
            <select
              id="pagament-edit-metode"
              className={inputClasses}
              value={metodePagament}
              onChange={(event) => setMetodePagament(event.target.value as MetodePagament)}
            >
              {METODE_PAGAMENT_OPTIONS.map((opcio) => (
                <option key={opcio.value} value={opcio.value}>{opcio.label}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-text-secondary">
              Per exemple, per cobrar un rebut en efectiu o per canviar a domiciliació.
            </p>
          </div>

          <p className="text-xs text-text-secondary">
            Només es poden editar els pagaments pendents. El canvi no altera el període facturat.
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-muted p-5 sm:p-6">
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
            disabled={isSaving || preuInvalid}
            className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Desant…' : 'Desa els canvis'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
