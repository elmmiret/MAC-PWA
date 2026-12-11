interface DeleteIconButtonProps {
  // Texto que describe qué se elimina (se usa como nombre accesible y como title).
  label: string;
  onClick: () => void;
  // Botón deshabilitado (por ejemplo, cuando no hay nada seleccionado que borrar).
  disabled?: boolean;
}

// Botón de icono para eliminar una fila (papelera). El icono va en SVG inline, con
// las líneas en rojo, para no añadir dependencias al proyecto.
export function DeleteIconButton({ label, onClick, disabled = false }: DeleteIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-red-600 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        {/* Tapa */}
        <path d="M3 6h18" />
        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
        {/* Cuerpo */}
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        {/* Líneas interiores */}
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </svg>
    </button>
  );
}
