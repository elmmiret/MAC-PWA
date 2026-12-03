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
// La pista es verde cuando está activo y roja cuando está apagado.
// El área táctil se amplía con un pseudo-elemento para alcanzar los 44px
// sin alterar el diseño.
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
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full px-1 transition-colors focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 after:absolute after:-inset-2 after:content-[''] disabled:cursor-wait disabled:opacity-60 ${
        checked ? 'bg-green-600' : 'bg-red-500'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-0'
        }`}
      />
    </button>
  );
}
