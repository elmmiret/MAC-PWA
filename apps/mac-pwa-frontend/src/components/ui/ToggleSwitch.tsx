import type { ReactNode } from 'react';

interface ToggleSwitchProps {
  // Estado actual del interruptor.
  checked: boolean;
  // Se llama al pulsar el interruptor (no cambia el estado por sí mismo).
  onToggle: () => void;
  // Nombre accesible: describe la acción, por ejemplo "Activa la quota X".
  label: string;
  disabled?: boolean;
  isPending?: boolean;
  // Tono de la pista:
  // - 'success' (por defecto): verde cuando está activo y rojo cuando está apagado, con la knob blanca.
  // - 'brand': azul cuando está activo y gris cuando está apagado, con el icono dentro (sin knob).
  tone?: 'success' | 'brand';
  // Icono que se muestra dentro de la pista (solo con el tono 'brand').
  icon?: ReactNode;
}

// Interruptor reutilizable con el patrón role="switch" y aria-checked.
// El botón es el área táctil (44px, el mínimo táctil del proyecto) y el óvalo
// interior es solo el control visual. No pueden ser el mismo elemento: el
// proyecto aplica min-height: 44px a todos los botones, así que un botón con
// h-6 seguiría midiendo 44px y la knob blanca quedaría desligada del borde.
export function ToggleSwitch({
  checked,
  onToggle,
  label,
  disabled = false,
  isPending = false,
  tone = 'success',
  icon,
}: ToggleSwitchProps) {
  const isBrand = tone === 'brand';

  const trackClasses = isBrand
    ? checked
      ? 'bg-brand-500 justify-center'
      : 'bg-slate-300 justify-center'
    : checked
      ? 'bg-green-600'
      : 'bg-red-500';

  const iconClasses = checked ? 'text-white' : 'text-slate-700';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={isPending || undefined}
      disabled={disabled || isPending}
      onClick={onToggle}
      className="inline-flex min-h-11 items-center justify-center rounded-full disabled:cursor-wait disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-6 shrink-0 items-center rounded-full px-1 transition-colors ${
          isBrand ? 'w-9' : 'w-13'
        } ${trackClasses}`}
      >
        {isBrand && icon ? (
          <span className={`pointer-events-none inline-flex h-4 w-4 items-center justify-center ${iconClasses}`}>
            {icon}
          </span>
        ) : (
          <span
            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              checked ? 'translate-x-7' : 'translate-x-0'
            }`}
          />
        )}
      </span>
    </button>
  );
}
