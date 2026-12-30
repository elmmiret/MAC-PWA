import { useEffect, useState } from 'react';

interface NoticiaCarouselProps {
  // URLs de les imatges de la notícia (de 0 a 5).
  images: string[];
  // Títol de la notícia: serveix per descriure les imatges.
  titol: string;
}

// Carrusel de les imatges d'una notícia: una imatge visible, els botons
// «anterior» i «següent» i un comptador de la posició. També es pot navegar
// amb les fletxes del teclat.
export function NoticiaCarousel({ images, titol }: NoticiaCarouselProps) {
  const [index, setIndex] = useState(0);
  // Índex de la imatge que no s'ha pogut carregar. En canviar d'imatge es torna
  // a intentar la càrrega, perquè el valor deixa de coincidir amb l'índex.
  const [failedIndex, setFailedIndex] = useState<number | null>(null);

  // Navegació amb el teclat (només si hi ha més d'una imatge).
  useEffect(() => {
    if (images.length < 2) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1));
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(images.length - 1, current + 1));
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images.length]);

  if (images.length === 0) return null;

  const imatge = images[index];
  const esPrimera = index === 0;
  const esUltima = index === images.length - 1;

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl border border-brand-100 bg-brand-50/60">
        {failedIndex === index ? (
          <div className="flex h-48 items-center justify-center" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-10 w-10 text-brand-300"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          </div>
        ) : (
          <img
            src={imatge}
            alt={`Imatge ${index + 1} de ${images.length} de la notícia «${titol}»`}
            onError={() => setFailedIndex(index)}
            className="mx-auto max-h-96 w-full object-contain"
          />
        )}

        {images.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Mostra la imatge anterior"
              disabled={esPrimera}
              onClick={() => setIndex((current) => Math.max(0, current - 1))}
              className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 text-xl leading-none text-brand-700 shadow transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              aria-label="Mostra la imatge següent"
              disabled={esUltima}
              onClick={() => setIndex((current) => Math.min(images.length - 1, current + 1))}
              className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 text-xl leading-none text-brand-700 shadow transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span aria-hidden="true">›</span>
            </button>
          </>
        ) : null}
      </div>

      {images.length > 1 ? (
        <p className="text-center text-sm text-text-secondary" aria-live="polite">
          Imatge {index + 1} de {images.length}
        </p>
      ) : null}
    </div>
  );
}
