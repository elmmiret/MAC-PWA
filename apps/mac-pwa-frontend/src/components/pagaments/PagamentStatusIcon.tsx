import type { ReactNode } from 'react';

interface PagamentStatusIconProps {
  // Estat del pagament: PAGAT, PENDENT o CANCELAT.
  estat: string;
  // Classes del SVG (per ajustar la mida).
  className?: string;
}

// Icono del estado del pagament: check verde (pagat), reloj ámbar (pendent) o
// cruz roja (cancel·lat). El icono lleva SVG inline para no añadir dependencias.
// El texto del estado solo se usa como nombre accesible (aria-label) y como
// texto emergente (title), porque en la tabla el estado se muestra con el icono.
function statusIcon(estat: string): { label: string; color: string; path: ReactNode } {
  switch (estat) {
    case 'PAGAT':
      return {
        label: 'Pagat',
        color: 'text-green-600',
        path: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8.5 12 2.5 2.5 4.5-5" />
          </>
        ),
      };
    case 'CANCELAT':
      return {
        label: 'Cancel·lat',
        color: 'text-red-600',
        path: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m9.5 9.5 5 5" />
            <path d="m14.5 9.5-5 5" />
          </>
        ),
      };
    default:
      return {
        label: 'Pendent',
        color: 'text-amber-600',
        path: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5V12l3 2" />
          </>
        ),
      };
  }
}

export function PagamentStatusIcon({ estat, className = 'h-6 w-6' }: PagamentStatusIconProps) {
  const { label, color, path } = statusIcon(estat);

  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex items-center justify-center ${color}`}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        {path}
      </svg>
    </span>
  );
}
