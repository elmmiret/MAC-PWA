import { useState } from 'react';

interface NoticiaThumbnailProps {
  // URL de la imatge de portada (pot ser null).
  portada: string | null;
  // «sm» a la taula, «lg» a les targetes del mòbil.
  size?: 'sm' | 'lg';
}

// Miniatura de la portada d'una notícia. És decorativa (el títol ja és al costat),
// però si la imatge no es pot carregar —per exemple, perquè les regles del
// Storage encara no permeten la lectura pública— es mostra un requadre buit en
// lloc d'una imatge trencada.
export function NoticiaThumbnail({ portada, size = 'sm' }: NoticiaThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  const sizeClasses = size === 'lg' ? 'h-24 w-32' : 'h-20 w-28';
  const iconClasses = size === 'lg' ? 'h-8 w-8' : 'h-7 w-7';

  if (!portada || hasError) {
    return (
      <div
        aria-hidden="true"
        className={`flex ${sizeClasses} shrink-0 items-center justify-center rounded-lg border border-brand-100 bg-brand-50`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`${iconClasses} text-brand-300`}
        >
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={portada}
      alt=""
      loading="lazy"
      onError={() => setHasError(true)}
      className={`${sizeClasses} shrink-0 rounded-lg border border-brand-100 object-cover`}
    />
  );
}
