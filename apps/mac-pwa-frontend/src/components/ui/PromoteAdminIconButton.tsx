import { ShieldCheckIcon } from '../icons';

interface PromoteAdminIconButtonProps {
  // Texto que describe la acción (se usa como nombre accesible).
  label: string;
  // Explicación que sale al pasar el ratón (por ejemplo, por qué está deshabilitado).
  title?: string;
  onClick: () => void;
  // Botón deshabilitado (por ejemplo, cuando el usuario no se puede promover).
  disabled?: boolean;
}

// Botón de icono para promover un usuario a administrador (escudo con un check). El
// icono va en SVG inline para no añadir dependencias al proyecto.
export function PromoteAdminIconButton({ label, title, onClick, disabled = false }: PromoteAdminIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title ?? label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
    >
      <ShieldCheckIcon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
