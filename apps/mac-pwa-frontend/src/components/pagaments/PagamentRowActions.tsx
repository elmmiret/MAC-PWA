import type { PagamentListResponseDTO } from 'shared';

interface PagamentRowActionsProps {
  pagament: PagamentListResponseDTO;
  // Indica que hay una acción en curso (para deshabilitar los botones).
  isPending: boolean;
  onMarkPaid: () => void;
  onMarkCanceled: () => void;
  onEdit: () => void;
  onMarkRetornat: () => void;
}

// Acciones de una fila:
//  - Pagament PENDENT: marcar com a pagat, cancel·lat o editar.
//  - Pagament PAGAT: marcar com a retornat (el banco lo ha devuelto).
// El resto de estados no admiten ninguna de estas acciones.
// Los iconos van en SVG inline para no añadir dependencias al proyecto.
export function PagamentRowActions({
  pagament,
  isPending,
  onMarkPaid,
  onMarkCanceled,
  onEdit,
  onMarkRetornat,
}: PagamentRowActionsProps) {
  const labelBase = `el pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`;

  if (pagament.estat === 'PAGAT') {
    return (
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={onMarkRetornat}
          disabled={isPending}
          aria-label={`Marca com a retornat ${labelBase}`}
          title={`Marca com a retornat ${labelBase}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-orange-700 transition-colors hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-wait disabled:opacity-60"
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
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10a5 5 0 0 1 0 10H9" />
          </svg>
        </button>
      </div>
    );
  }

  if (pagament.estat !== 'PENDENT') return null;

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

      <button
        type="button"
        onClick={onEdit}
        disabled={isPending}
        aria-label={`Edita ${labelBase}`}
        title={`Edita ${labelBase}`}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-brand-700 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-wait disabled:opacity-60"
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
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </div>
  );
}
