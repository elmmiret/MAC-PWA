interface QuotaStateIconProps {
  activa: boolean;
  className?: string;
}

// Icono de estado de la quota: círculo verde con un check cuando está activa y
// círculo rojo con una cruz cuando está inactiva. Es decorativo (aria-hidden),
// por eso la página lo acompaña de un texto solo para lectores de pantalla.
export function QuotaStateIcon({ activa, className = '' }: QuotaStateIconProps) {
  return (
    <span
      aria-hidden="true"
      title={activa ? 'Activa' : 'Inactiva'}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
        activa ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
      } ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
      >
        {activa ? <path d="M5 13l4 4L19 7" /> : <path d="M6 6l12 12M18 6L6 18" />}
      </svg>
    </span>
  );
}
