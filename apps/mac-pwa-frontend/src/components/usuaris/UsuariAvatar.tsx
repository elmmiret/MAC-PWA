import type { UsuariResponseDTO } from 'shared';
import { getUsuariDisplayName } from '../../lib/usuari';

interface UsuariAvatarProps {
  usuari: UsuariResponseDTO;
  size?: 'md' | 'lg';
}

export function UsuariAvatar({ usuari, size = 'md' }: UsuariAvatarProps) {
  const name = getUsuariDisplayName(usuari);
  const dimensions = size === 'lg' ? 64 : 44;
  const classes = size === 'lg' ? 'h-16 w-16 text-xl' : 'h-11 w-11 text-sm';

  if (usuari.imatgePerfil) {
    return (
      <img
        src={usuari.imatgePerfil}
        alt={`Perfil de ${name}`}
        width={dimensions}
        height={dimensions}
        loading="lazy"
        className={`${classes} shrink-0 rounded-full border border-brand-100 bg-muted object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${classes} flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800`}
    >
      {(usuari.nom?.[0] ?? usuari.emailPrincipal[0] ?? '?').toUpperCase()}
    </span>
  );
}
