import { REMESA_ESTAT_SELECTOR_OPTIONS, type RemesaEstatSelector } from '../../lib/remeses-filters';
import { EstatSelector } from '../filters/EstatSelector';

interface RemesaEstatSelectorProps {
  // Estat seleccionat al filtre principal.
  value: RemesaEstatSelector;
  onChange: (estat: RemesaEstatSelector) => void;
}

// Selector principal d'estat de les remeses (totes, generades, enviades,
// conciliades o anul·lades).
export function RemesaEstatSelector({ value, onChange }: RemesaEstatSelectorProps) {
  return (
    <EstatSelector
      ariaLabel="Filtre per estat de les remeses"
      options={REMESA_ESTAT_SELECTOR_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
