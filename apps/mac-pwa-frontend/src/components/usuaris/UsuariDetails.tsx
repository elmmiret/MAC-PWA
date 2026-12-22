import type { UsuariResponseDTO } from 'shared';
import { formatUsuariField, USUARI_DETALL_GROUPS, USUARI_FIELD_LABELS } from '../../lib/usuari';
import { DetallGroups } from '../ui/DetallGroups';

interface UsuariDetailsProps {
  usuari: UsuariResponseDTO;
  categoryName?: string;
}

// Dades de l'usuari, agrupades en seccions (identificació, dades personals,
// adreça, documentació, tutor legal, club, dades bancàries, pagaments i registre).
export function UsuariDetails({ usuari, categoryName }: UsuariDetailsProps) {
  return (
    <DetallGroups
      groups={USUARI_DETALL_GROUPS}
      labels={USUARI_FIELD_LABELS}
      values={usuari}
      renderValue={(field, values) => {
        const value = field === 'categoriaId' && values.categoriaId && categoryName
          ? `${categoryName} (${values.categoriaId})`
          : formatUsuariField(field, values[field]);

        return value;
      }}
    />
  );
}
