import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { UsuariResponseDTO } from 'shared';
import { getUsuariDisplayName } from '../../lib/usuari';
import { UsuariAvatar } from './UsuariAvatar';
import { UsuariDetails } from './UsuariDetails';
import { UsuariEditForm } from './UsuariEditForm';
import { PromoteAdminButton } from './PromoteAdminButton';
import { DemoteAdminButton } from './DemoteAdminButton';

interface UsuariDialogProps {
  usuari: UsuariResponseDTO;
  categoryName?: string;
  initialMode: 'view' | 'edit';
  // Avís que es mostra a dalt del diàleg (p. ex. l'usuari acabat de registrar).
  notice?: string | null;
  onClose: () => void;
  onUpdated: (usuari: UsuariResponseDTO) => void;
  // Se pide la promoción a administrador (la página muestra la confirmación).
  onRequestPromote: (usuari: UsuariResponseDTO) => void;
  // Se pide la degradación de administrador (la página muestra la confirmación).
  onRequestDemote: (usuari: UsuariResponseDTO) => void;
}

export function UsuariDialog({ usuari, categoryName, initialMode, notice, onClose, onUpdated, onRequestPromote, onRequestDemote }: UsuariDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(initialMode);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const displayName = getUsuariDisplayName(usuari);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleSaved(updatedUsuari: UsuariResponseDTO) {
    onUpdated(updatedUsuari);
    setSuccessMessage('Dades de l’usuari desades correctament.');
    setMode('view');
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="usuari-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <UsuariAvatar usuari={usuari} />
          <div className="min-w-0">
            <h2 id="usuari-dialog-title" className="break-words text-lg font-semibold text-text">
              {mode === 'edit' ? `Edita ${displayName}` : displayName}
            </h2>
            <p className="break-words text-sm text-text-secondary">{categoryName ?? 'Sense categoria'}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {usuari.admin ? (
            <DemoteAdminButton usuari={usuari} onClick={() => onRequestDemote(usuari)} />
          ) : (
            <PromoteAdminButton usuari={usuari} onClick={() => onRequestPromote(usuari)} />
          )}
          <button
            type="button"
            aria-label="Tanca la finestra"
            onClick={onClose}
            className="min-h-11 min-w-11 shrink-0 rounded-xl text-2xl leading-none text-brand-700 transition-colors hover:bg-brand-100"
          >
            ×
          </button>
        </div>
      </header>

      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {notice ? (
          <p role="status" aria-live="polite" className="m-5 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm font-medium text-brand-900 sm:mx-6">
            {notice}
          </p>
        ) : null}

        {successMessage ? (
          <p role="status" aria-live="polite" className="m-5 rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900 sm:mx-6">
            {successMessage}
          </p>
        ) : null}

        {mode === 'edit' ? (
          <UsuariEditForm usuari={usuari} onSaved={handleSaved} onCancel={() => setMode('view')} />
        ) : (
          <>
            <UsuariDetails usuari={usuari} />
            <div className="flex justify-end border-t border-muted p-5 sm:px-6">
              <button
                type="button"
                onClick={() => {
                  setSuccessMessage(null);
                  setMode('edit');
                }}
                className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
              >
                Edita les dades
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
