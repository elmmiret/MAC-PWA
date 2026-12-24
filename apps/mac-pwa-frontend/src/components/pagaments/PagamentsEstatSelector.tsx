import { ESTAT_SELECTOR_OPTIONS, type EstatSelector } from '../../lib/pagaments-filters';
import { EstatSelector as EstatSelectorButtons } from '../filters/EstatSelector';

interface PagamentsEstatSelectorProps {
  // Estat seleccionat al filtre principal.
  value: EstatSelector;
  onChange: (estat: EstatSelector) => void;
}

// Selector principal d'estat dels pagaments (tots, pendent, pagat o cancel·lat).
// Es comparteix entre la pàgina de pagaments i el diàleg de pagaments d'un usuari.
export function PagamentsEstatSelector({ value, onChange }: PagamentsEstatSelectorProps) {
  return (
    <EstatSelectorButtons
      ariaLabel="Filtre per estat dels pagaments"
      options={ESTAT_SELECTOR_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
