import { ADMIN_FILTER_OPTIONS, type AdminFilter } from '../../lib/usuaris-filters';
import { EstatSelector } from '../filters/EstatSelector';

interface UsuarisAdminSelectorProps {
  // Filtre d'administradors seleccionat.
  value: AdminFilter;
  onChange: (value: AdminFilter) => void;
}

// Selector principal d'administradors (no administradors, administradors o tots).
// El rol d'administrador viu al claim de Firebase, de manera que el backend
// resol el filtre.
export function UsuarisAdminSelector({ value, onChange }: UsuarisAdminSelectorProps) {
  return (
    <EstatSelector
      ariaLabel="Filtre per administradors"
      options={ADMIN_FILTER_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
