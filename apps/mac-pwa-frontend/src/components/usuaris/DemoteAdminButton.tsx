import type { UsuariResponseDTO } from 'shared';
import { getDemoteAdminBlockedReason, getUsuariDisplayName } from '../../lib/usuari';
import { DemoteAdminIconButton } from '../ui/DemoteAdminIconButton';

interface DemoteAdminButtonProps {
  usuari: UsuariResponseDTO;
  // Se pide la degradación (el botón de confirmación lo pone la página).
  onClick: () => void;
}

// Botón para quitar el rol de administrador a un usuario.
//
// La degradación no tiene restricciones (el backend solo exige que el usuario
// exista), pero sin cuenta de Firebase no hay claim que retirar: en ese caso el
// botón queda deshabilitado y explica por qué.
export function DemoteAdminButton({ usuari, onClick }: DemoteAdminButtonProps) {
  const blockedReason = getDemoteAdminBlockedReason(usuari);
  const label = `Degrada ${getUsuariDisplayName(usuari)} d’administrador`;

  return (
    <DemoteAdminIconButton
      label={label}
      title={blockedReason ?? label}
      disabled={blockedReason !== null}
      onClick={onClick}
    />
  );
}
