import type { ReactNode } from 'react';

interface RemesaStatusIconProps {
  // Estat de la remesa: GENERADA, ENVIADA, CONCILIADA o ANULLADA.
  estat: string;
  // Classes del SVG (per ajustar la mida).
  className?: string;
}

// Icono del estado de la remesa: documento azul (generada), flecha verde
// (enviada), check verde (conciliada) o cruz roja (anul·lada). El icono lleva
// SVG inline para no añadir dependencias.
// El texto del estado solo se usa como nombre accesible (aria-label) y como
// texto emergente (title), porque en la tabla el estado se muestra con el icono.
function statusIcon(estat: string): { label: string; color: string; path: ReactNode } {
  switch (estat) {
    case 'ENVIADA':
      return {
        label: 'Enviada',
        color: 'text-blue-600',
        path: (
          <>
            <path d="M21 3 10.5 13.5" />
            <path d="M21 3l-6.5 18-4-8-8-4z" />
          </>
        ),
      };
    case 'CONCILIADA':
      return {
        label: 'Conciliada',
        color: 'text-green-600',
        path: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8.5 12 2.5 2.5 4.5-5" />
          </>
        ),
      };
    case 'ANULLADA':
      return {
        label: 'Anul·lada',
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
        label: 'Generada',
        color: 'text-amber-600',
        path: (
          <>
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5" />
          </>
        ),
      };
  }
}

export function RemesaStatusIcon({ estat, className = 'h-6 w-6' }: RemesaStatusIconProps) {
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
