import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { NoticiaResponseDTO } from 'shared';
import { ApiError, apiGet } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { LoadingSkeleton, QueryError } from '../ui/QueryFeedback';
import { EditIconButton } from '../ui/EditIconButton';
import { DeleteIconButton } from '../ui/DeleteIconButton';
import { NoticiaCarousel } from './NoticiaCarousel';

interface NoticiaDetallDialogProps {
  noticiaId: string;
  // Només l'administrador pot editar i esborrar notícies.
  isAdmin: boolean;
  onClose: () => void;
  // L'administrador demana l'edició o l'esborrat (la pàgina ho encamina).
  onRequestEdit?: (noticia: NoticiaResponseDTO) => void;
  onRequestDelete?: (noticia: NoticiaResponseDTO) => void;
}

// Diàleg de lectura d'una notícia: la portada, el text i el carrusel de les
// imatges que l'acompanyen.
export function NoticiaDetallDialog({
  noticiaId,
  isAdmin,
  onClose,
  onRequestEdit,
  onRequestDelete,
}: NoticiaDetallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [portadaError, setPortadaError] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  const detallQuery = useQuery({
    queryKey: ['noticies', 'detall', noticiaId],
    queryFn: () => apiGet<NoticiaResponseDTO>(`/noticies/${noticiaId}`),
  });

  const noticia = detallQuery.data;
  const errorMessage = detallQuery.error instanceof ApiError
    ? detallQuery.error.message
    : 'No s’ha pogut carregar la notícia.';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="noticia-detall-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-surface p-0 text-text shadow-2xl backdrop:bg-brand-900/60 backdrop:backdrop-blur-sm open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-muted bg-brand-50 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="noticia-detall-dialog-title" className="break-words text-lg font-semibold text-text">
            {noticia ? noticia.titol : 'Notícia'}
          </h2>
          <p className="break-words text-sm text-text-secondary">
            {noticia ? `Publicada el ${formatDate(noticia.createdAt)}` : 'Carregant la notícia…'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isAdmin && noticia ? (
            <>
              <EditIconButton
                label={`Edita la notícia «${noticia.titol}»`}
                onClick={() => onRequestEdit?.(noticia)}
              />
              <DeleteIconButton
                label={`Esborra la notícia «${noticia.titol}»`}
                onClick={() => onRequestDelete?.(noticia)}
              />
            </>
          ) : null}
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
        {detallQuery.isLoading ? (
          <div className="p-5 sm:p-6">
            <LoadingSkeleton rows={4} label="Carregant la notícia…" />
          </div>
        ) : null}

        {detallQuery.isError ? (
          <div className="p-5 sm:p-6">
            <QueryError message={errorMessage} onRetry={() => void detallQuery.refetch()} />
          </div>
        ) : null}

        {noticia ? (
          <div className="space-y-6 p-5 sm:p-6">
            {noticia.portada && !portadaError ? (
              <img
                src={noticia.portada}
                alt={`Portada de la notícia «${noticia.titol}»`}
                onError={() => setPortadaError(true)}
                className="mx-auto max-h-80 w-full rounded-xl border border-brand-100 object-contain"
              />
            ) : null}

            {noticia.text ? (
              <p className="whitespace-pre-line text-base leading-relaxed text-text">{noticia.text}</p>
            ) : null}

            <NoticiaCarousel key={noticia.id} images={noticia.imatges} titol={noticia.titol} />
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
