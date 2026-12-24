import { UsersIcon } from '../icons';

interface AtletesIconButtonProps {
  // Texto que describe la acción (se usa como nombre accesible y como title).
  label: string;
  onClick: () => void;
}

// Botón de icono (grupo de personas) para abrir los atletas de un ranking. El
// icono es el UsersIcon compartido, para no añadir dependencias al proyecto.
export function AtletesIconButton({ label, onClick }: AtletesIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <UsersIcon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
