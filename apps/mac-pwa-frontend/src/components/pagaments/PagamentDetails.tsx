import type { PagamentListResponseDTO } from 'shared';
import { formatCurrency, formatDate } from '../../lib/format';
import { formatPagamentConcepte } from '../../lib/pagaments';

interface PagamentDetailsProps {
  pagament: PagamentListResponseDTO;
  // Si és false, no es mostra el número de soci ni el nom de l'usuari (diàleg de pagaments
  // d'un usuari concret, on l'usuari ja és a la capçalera).
  showUsuari?: boolean;
}

// «Xips» amb les dades clau del pagament: la quota, l'import i les dates.
const chipClasses = 'inline-flex items-center rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-100';
const chipPriceClasses = 'inline-flex items-center rounded-lg bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white';

// Bloque de dades del pagament, compartit per la fila de la taula i per la
// targeta del mòbil, perquè tots dos es mostrin exactament igual.
export function PagamentDetails({ pagament, showUsuari = true }: PagamentDetailsProps) {
  const concepte = formatPagamentConcepte(pagament.concepte, pagament.createdAt);

  return (
    <div className="min-w-0 space-y-2">
      {showUsuari ? (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="break-words font-semibold text-text">
            {pagament.usuariNumeroSoci ?? pagament.usuariEmail}
          </span>
          {pagament.usuariNom ? (
            <span className="break-words text-sm text-text-secondary">{pagament.usuariNom}</span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className={chipClasses}>{pagament.quotaConfigNom}</span>
        <span className={chipPriceClasses}>{formatCurrency(pagament.preu)}</span>
        <span className={`${chipClasses} tabular-nums`}>Venciment {formatDate(pagament.dataLimit)}</span>
        {pagament.dataPagament ? (
          <span className={`${chipClasses} tabular-nums`}>Pagat el {formatDate(pagament.dataPagament)}</span>
        ) : null}
        {pagament.remesaNom ? (
          <span className={chipClasses} title={pagament.remesaId ?? undefined}>
            Remesa: {pagament.remesaNom}
          </span>
        ) : null}
        {pagament.periodeFacturacio ? (
          <span className={`${chipClasses} tabular-nums`}>Període {pagament.periodeFacturacio}</span>
        ) : null}
      </div>

      {concepte ? <p className="break-words text-xs text-text-secondary">{concepte}</p> : null}
    </div>
  );
}
