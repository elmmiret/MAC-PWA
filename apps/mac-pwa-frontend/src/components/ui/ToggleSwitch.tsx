interface ToggleSwitchProps {
  // Estado actual del interruptor.
  checked: boolean;
  // Se llama al pulsar el interruptor (no cambia el estado por sí mismo).
  onToggle: () => void;
  // Nombre accesible: describe la acción, por ejemplo "Activa la quota X".
  label: string;
  disabled?: boolean;
  isPending?: boolean;
}

// Interruptor reutilizable con el patrón role="switch" y aria-checked.
// El botón es el área táctil (44px, el mínimo táctil del proyecto) y el óvalo
// interior es solo el control visual. No pueden ser el mismo elemento: el
// proyecto aplica min-height: 44px a todos los botones, así que un botón con
// h-6 seguiría midiendo 44px y la knob blanca quedaría desligada del borde.
// La pista es verde cuando está activo y roja cuando está apagado.
export function ToggleSwitch({
  checked,
  onToggle,
  label,
  disabled = false,
  isPending = false,
}: ToggleSwitchProps) {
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
        className={`inline-flex h-6 w-13 shrink-0 items-center rounded-full px-1 transition-colors ${
          checked ? 'bg-green-600' : 'bg-red-500'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-7' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
