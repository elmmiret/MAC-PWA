import type { UsuariResponseDTO } from 'shared';
import { getPromoteAdminBlockedReason, getUsuariDisplayName } from '../../lib/usuari';
import { PromoteAdminIconButton } from '../ui/PromoteAdminIconButton';

interface PromoteAdminButtonProps {
  usuari: UsuariResponseDTO;
  // Es demana la promoció (el botó de confirmació el posa la pàgina).
  onClick: () => void;
}

// Botón para promover un usuario a administrador.
//
// El backend (POST /auth/set-admin) valida el estado final del usuario: tiene que
// existir, no puede tener recibos (un administrador no se cobra) ni categoría (no
// aparece en las listas) y necesita un cuenta de Firebase. Aquí se replican esas
// reglas para deshabilitar el botón y explicar por qué, sin hacer un viaje al
// servidor.
export function PromoteAdminButton({ usuari, onClick }: PromoteAdminButtonProps) {
  const blockedReason = getPromoteAdminBlockedReason(usuari);
  const label = `Promou ${getUsuariDisplayName(usuari)} a administrador`;

  return (
    <PromoteAdminIconButton
      label={label}
      title={blockedReason ?? label}
      disabled={blockedReason !== null}
      onClick={onClick}
    />
  );
}
