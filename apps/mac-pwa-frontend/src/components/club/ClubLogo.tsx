import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LogotipClubResponseDTO } from 'shared';
import { apiGet } from '../../lib/api';

interface ClubLogoProps {
  // «sm» per a la barra lateral, «lg» per a la pantalla d'inici de sessió.
  size?: 'sm' | 'lg';
  // Text alternatiu: buit (decoratiu) a la barra lateral, textual al login.
  alt?: string;
}

// El logotip del club (al Storage de Firebase). Si el club no en té, o si la
// imatge no es pot carregar, es mostra la lletra «M».
//
// L'endpoint és públic: el logotip també s'ha de veure a la pantalla d'inici
// de sessió, on encara no hi ha cap sessió oberta.
export function ClubLogo({ size = 'sm', alt = '' }: ClubLogoProps) {
  const logotipQuery = useQuery({
    queryKey: ['configuracioClub', 'logotip'],
    queryFn: () => apiGet<LogotipClubResponseDTO>('/configuracioClub/logotip'),
    staleTime: 10 * 60 * 1000,
  });

  const [hasError, setHasError] = useState(false);
  const logotip = logotipQuery.data?.logotip ?? null;

  const sizeClasses = size === 'lg'
    ? 'h-16 w-16 rounded-2xl text-2xl'
    : 'h-9 w-9 rounded-lg text-lg';

  if (!logotip || hasError) {
    return (
      <div className={`flex ${sizeClasses} items-center justify-center bg-accent-500 font-black text-brand-500`}>
        {/* La «M» substitueix la imatge: és decorativa, però el text alternatiu
            (si n'hi ha) en descriu el paper. */}
        <span aria-hidden="true">M</span>
        {alt ? <span className="sr-only">{alt}</span> : null}
      </div>
    );
  }

  return (
    <img
      src={logotip}
      alt={alt}
      onError={() => setHasError(true)}
      className={`${sizeClasses} border border-brand-400 bg-surface object-contain`}
    />
  );
}
