import type { PagamentListResponseDTO } from 'shared';

interface PagamentRowActionsProps {
  pagament: PagamentListResponseDTO;
  // Indica que hay una acción en curso (para deshabilitar los botones).
  isPending: boolean;
  onMarkPaid: () => void;
  onMarkCanceled: () => void;
}

// Acciones de una fila: marcar el pagament como pagat o cancel·lat.
// Solo se muestran si el pagament está en PENDENT (los demás no se pueden cambiar).
// Los iconos van en SVG inline para no añadir dependencias al proyecto.
export function PagamentRowActions({ pagament, isPending, onMarkPaid, onMarkCanceled }: PagamentRowActionsProps) {
  if (pagament.estat !== 'PENDENT') return null;

  const labelBase = `el pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`;

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={onMarkPaid}
        disabled={isPending}
        aria-label={`Marca com a pagat ${labelBase}`}
        title={`Marca com a pagat ${labelBase}`}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-green-700 transition-colors hover:bg-green-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-wait disabled:opacity-60"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </button>

      <button
        type="button"
        onClick={onMarkCanceled}
        disabled={isPending}
        aria-label={`Marca com a cancel·lat ${labelBase}`}
        title={`Marca com a cancel·lat ${labelBase}`}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-red-600 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-wait disabled:opacity-60"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>
    </div>
  );
}
