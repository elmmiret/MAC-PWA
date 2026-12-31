import { ChevronRightIcon } from '../icons';

interface PaymentsPageIconButtonProps {
  // Texto que describe la acción (se usa como nombre accesible y como title).
  label: string;
  onClick: () => void;
}

// Botón de icono (chevron) para ir a la página de pagaments con el filtro del
// usuario aplicado. El icono ya existe en `src/components/icons.tsx`.
export function PaymentsPageIconButton({ label, onClick }: PaymentsPageIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <ChevronRightIcon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
