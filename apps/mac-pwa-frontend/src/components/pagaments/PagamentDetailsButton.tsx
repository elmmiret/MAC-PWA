import type { PagamentListResponseDTO } from 'shared';
import { PagamentDetails } from './PagamentDetails';

interface PagamentDetailsButtonProps {
  pagament: PagamentListResponseDTO;
  // Si és false, no es mostra el número de soci ni el nom de l'usuari (diàleg de pagaments
  // d'un usuari concret, on l'usuari ja és a la capçalera).
  showUsuari?: boolean;
  // Obre el diàleg amb el detall complet del pagament.
  onOpen: () => void;
}

// Les dades del pagament de la fila, com a botó: en clicar s'obre el diàleg amb el
// detall complet (el que no cap a la fila). És un botó de veritat, de manera que
// també s'hi arriba amb el teclat.
export function PagamentDetailsButton({ pagament, showUsuari = true, onOpen }: PagamentDetailsButtonProps) {
  const label = `Mostra el detall del pagament de ${pagament.usuariNumeroSoci ?? pagament.usuariEmail}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      title={label}
      className="min-h-11 w-full rounded-xl px-2 py-1 text-left transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <PagamentDetails pagament={pagament} showUsuari={showUsuari} />
    </button>
  );
}
