import { countActiveFilterValues, filterRangeValue } from './urlFilters';

// Filtres dels atletes d'un ranking. Són l'estat local del diàleg: no es
// guarden a la URL perquè el diàleg és un context propi.
export type AtletaRankingsFiltersState = {
  // Text buscat al nom complet de l'atleta (totes les paraules han d'aparèixer).
  cerca: string;
  // Text buscat dins de la localitat de la marca.
  localitat: string;
  // Rang de dates de la marca (AAAA-MM-DD).
  dataMarcaInici: string;
  dataMarcaFi: string;
};

export const EMPTY_ATLETA_RANKINGS_FILTERS: AtletaRankingsFiltersState = {
  cerca: '',
  localitat: '',
  dataMarcaInici: '',
  dataMarcaFi: '',
};

// Query string per a l'API amb els filtres actius i el límit de pàgina. El
// ranking sempre hi és: sense ell el backend no sap l'ordre de les marques.
export function buildAtletaRankingsApiQuery(
  filters: AtletaRankingsFiltersState,
  rankingId: string,
  limit: number,
): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('rankingId', rankingId);

  if (filters.cerca) params.set('cerca', filters.cerca);
  if (filters.localitat) params.set('localitat', filters.localitat);
  if (filters.dataMarcaInici) params.set('dataMarcaInici', filters.dataMarcaInici);
  if (filters.dataMarcaFi) params.set('dataMarcaFi', filters.dataMarcaFi);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveAtletaRankingsFilters(filters: AtletaRankingsFiltersState): number {
  return countActiveFilterValues({
    cerca: filters.cerca,
    localitat: filters.localitat,
    // El rang de dates compta com un sol filtre.
    dataMarca: filterRangeValue(filters.dataMarcaInici, filters.dataMarcaFi),
  });
}
