import type { UsuariResponseDTO } from 'shared';

interface UsuariAvatarProps {
  usuari: UsuariResponseDTO;
  size?: 'md' | 'lg';
}

export function UsuariAvatar({ usuari, size = 'md' }: UsuariAvatarProps) {
  const classes = size === 'lg' ? 'h-16 w-16 text-xl' : 'h-11 w-11 text-sm';

  return (
    <span
      aria-hidden="true"
      className={`${classes} flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800`}
    >
      {(usuari.nom?.[0] ?? usuari.emailPrincipal[0] ?? '?').toUpperCase()}
    </span>
  );
}
