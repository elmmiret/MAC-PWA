import type { PagamentListResponseDTO } from 'shared';

interface PagamentRetryButtonProps {
  pagament: PagamentListResponseDTO;
  // Indica que hay una acción en curso (para deshabilitar el botón).
  isPending: boolean;
  // El pagament ya tiene un reintento vivo: no se puede volver a reintentar.
  hasActiveRetry: boolean;
  onRetry: () => void;
}

// Botón de reintento del cobro de un pagament.
//
// El backend solo permite reintentar un pagament en estado RETORNAT (el banco
// lo ha devuelto) y que no tenga ya un reintento vivo. El botón aparece
// únicamente en ese estado; el resto de estados no se pueden reintentar.
//
// El icono va en SVG inline para no añadir dependencias al proyecto.
export function PagamentRetryButton({
  pagament,
  isPending,
  hasActiveRetry,
  onRetry,
}: PagamentRetryButtonProps) {
  // Solo los pagaments retornados por el banco se pueden reintentar.
  if (pagament.estat !== 'RETORNAT') return null;

  const labelBase = `el pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`;
  const label = `Reintenta el cobrament de ${labelBase}`;
  const title = hasActiveRetry ? 'Aquest pagament ja té un reintent actiu' : label;

  return (
    <button
      type="button"
      onClick={onRetry}
      disabled={isPending || hasActiveRetry}
      aria-label={label}
      title={title}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-amber-700 transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-60"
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
        <path d="M21 12a9 9 0 1 1-3-6.7" />
        <path d="M21 3v6h-6" />
      </svg>
    </button>
  );
}
