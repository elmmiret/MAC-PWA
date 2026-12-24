import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';

interface ConfirmDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  isPending?: boolean;
  // Bloquea el botón de confirmar (p. ej. cuando la acción no se puede llevar a cabo).
  confirmDisabled?: boolean;
  // Acción destructiva: el botón de confirmar se pinta en rojo.
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// Diálogo de confirmación reutilizable, con el mismo patrón que UsuariDialog:
// <dialog> nativo, fondo difuminado y cierre con ESC.
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel·la',
  isPending = false,
  confirmDisabled = false,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isPending) onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isPending) onCancel();
      }}
      onClick={handleBackdropClick}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-6">
        <h2 id={titleId} className="text-balance text-lg font-semibold text-text">{title}</h2>
        <div className="mt-2 text-sm leading-6 text-text-secondary">{message}</div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending || confirmDisabled}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold text-white transition-colors disabled:cursor-wait disabled:opacity-60 ${
              destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-500 hover:bg-brand-600'
            }`}
          >
            {isPending ? 'Processant…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
