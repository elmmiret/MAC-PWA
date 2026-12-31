interface EditIconButtonProps {
  // Texto que describe qué se edita (se usa como nombre accesible y como title).
  label: string;
  onClick: () => void;
}

// Botón de icono para editar una fila (lápiz). El icono va en SVG inline para no
// añadir dependencias al proyecto.
export function EditIconButton({ label, onClick }: EditIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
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
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </button>
  );
}
