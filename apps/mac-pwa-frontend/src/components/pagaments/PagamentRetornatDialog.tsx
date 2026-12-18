import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import type { PagamentListResponseDTO } from 'shared';
import { ApiError, apiPatch } from '../../lib/api';
import { formatCurrency } from '../../lib/format';

interface PagamentRetornatDialogProps {
  pagament: PagamentListResponseDTO;
  onClose: () => void;
  // Avisa la pàgina del pagament marcat com a retornat.
  onSaved: (pagament: PagamentListResponseDTO) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

export function PagamentRetornatDialog({ pagament, onClose, onSaved }: PagamentRetornatDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [motiu, setMotiu] = useState(pagament.motiuRetorn ?? '');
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setIsSaving(true);
    setError(null);

    try {
      const actualitzat = await apiPatch<PagamentListResponseDTO>(
        `/pagaments/${pagament.id}/marcar-retornat`,
        motiu.trim() ? { motiu: motiu.trim() } : {},
      );
      onSaved(actualitzat);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No s’ha pogut marcar el pagament com a retornat.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pagament-retornat-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="pagament-retornat-dialog-title" className="text-lg font-semibold text-text">Marca el pagament com a retornat</h2>
          <p className="mt-0.5 truncate text-xs text-text-secondary">
            {pagament.usuariNumeroSoci ?? pagament.usuariEmail} · {formatCurrency(pagament.preu)}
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

          <p className="text-sm text-text-secondary">
            El banc ha devuelto el rebut. El pagament deixarà de tenir data de pagament i podrà
            reintentar-se amb un intent nou.
          </p>

          <div>
            <label className={labelClasses} htmlFor="pagament-retornat-motiu">Motiu del retorn</label>
            <input
              id="pagament-retornat-motiu"
              type="text"
              maxLength={255}
              placeholder="p. ex. AM04 - Saldo insuficient"
              className={inputClasses}
              value={motiu}
              onChange={(event) => setMotiu(event.target.value)}
            />
            <p className="mt-1.5 text-xs text-text-secondary">Opcional: el que indiqui el banc.</p>
          </div>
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
            disabled={isSaving}
            className="min-h-11 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Desant…' : 'Marca com a retornat'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
