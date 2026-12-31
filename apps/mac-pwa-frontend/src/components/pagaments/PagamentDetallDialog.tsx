import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PagamentDetallDTO, PagamentListResponseDTO } from 'shared';
import { ApiError, apiGet } from '../../lib/api';
import { formatCurrency } from '../../lib/format';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { PagamentStatusIcon } from './PagamentStatusIcon';
import { PagamentDetallFields } from './PagamentDetallFields';
import { PagamentEditDialog } from './PagamentEditDialog';

interface PagamentDetallDialogProps {
  pagamentId: string;
  onClose: () => void;
  // Se avisa cuando el pagament se ha editado (la página refresca las listas).
  onSaved?: (pagament: PagamentListResponseDTO) => void;
}

// Diàleg amb tota la informació d'un rebut. Té el mateix format que el diàleg de
// l'usuari (`UsuariDialog`): capçalera amb la identitat del rebut, el cos amb la
// llista de camps i el peu amb l'acció principal.
export function PagamentDetallDialog({ pagamentId, onClose, onSaved }: PagamentDetallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  // El detall es torna a llegir quan es canvia el pagament (marcar-lo pagat,
  // cancel·lar-lo o reintentar-lo), perquè la clau cau sota el prefix ['pagaments'].
  const detallQuery = useQuery({
    queryKey: ['pagaments', 'detall', pagamentId],
    queryFn: () => apiGet<PagamentDetallDTO>(`/pagaments/detall/${pagamentId}`),
  });

  const pagament = detallQuery.data;
  const errorMessage = detallQuery.error instanceof ApiError
    ? detallQuery.error.message
    : 'No s’ha pogut carregar el detall del pagament.';

  // Només es poden editar els rebuts pendents (ho diu el backend).
  const isEditable = pagament?.estat === 'PENDENT';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pagament-detall-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {pagament ? <PagamentStatusIcon estat={pagament.estat} /> : null}
          <div className="min-w-0">
            <h2 id="pagament-detall-dialog-title" className="break-words text-lg font-semibold text-text">
              {pagament ? (pagament.usuariNumeroSoci ?? pagament.usuariEmail) : 'Pagament'}
            </h2>
            <p className="break-words text-sm text-text-secondary">
              {pagament
                ? `${pagament.quotaConfigNom} · ${formatCurrency(pagament.preu)}`
                : 'Carregant el detall…'}
            </p>
          </div>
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

      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {detallQuery.isLoading ? (
          <div className="p-5 sm:p-6">
            <LoadingSkeleton rows={4} label="Carregant el detall del pagament…" />
          </div>
        ) : null}

        {detallQuery.isError ? (
          <div className="p-5 sm:p-6">
            <QueryError message={errorMessage} onRetry={() => void detallQuery.refetch()} />
          </div>
        ) : null}

        {pagament ? (
          <>
            <PagamentDetallFields pagament={pagament} />
            <div className="flex justify-end border-t border-muted p-5 sm:px-6">
              <button
                type="button"
                onClick={() => setIsEditOpen(true)}
                disabled={!isEditable}
                title={isEditable ? undefined : 'Només es poden editar els pagaments pendents.'}
                className="min-h-11 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Edita el pagament
              </button>
            </div>
          </>
        ) : null}
      </div>

      {isEditOpen && pagament ? (
        <PagamentEditDialog
          pagament={pagament}
          onClose={() => setIsEditOpen(false)}
          onSaved={(actualitzat) => {
            setIsEditOpen(false);
            onSaved?.(actualitzat);
          }}
        />
      ) : null}
    </dialog>
  );
}
