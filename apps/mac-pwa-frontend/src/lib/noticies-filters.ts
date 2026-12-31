import { countActiveFilterValues, filterRangeValue, mergeFilterParams } from './urlFilters';

// Estat dels filtres del llistat de notícies.
export type NoticiesFiltersState = {
  // Inclusió del rang de dates de publicació (AAAA-MM-DD). La data de
  // publicació és la de creació de la notícia (createdAt).
  dataInici: string;
  dataFi: string;
};

export const EMPTY_NOTICIES_FILTERS: NoticiesFiltersState = {
  dataInici: '',
  dataFi: '',
};

// Paràmetres que es guarden a la URL.
const FILTER_PARAM_KEYS = ['dataInici', 'dataFi'] as const;

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parseNoticiesFilters(searchParams: URLSearchParams): NoticiesFiltersState {
  return {
    dataInici: searchParams.get('dataInici') ?? '',
    dataFi: searchParams.get('dataFi') ?? '',
  };
}

// Aplica els filtres als paràmetres de la URL conservant la resta de paràmetres.
export function mergeNoticiesFilters(
  searchParams: URLSearchParams,
  filters: NoticiesFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    dataInici: filters.dataInici,
    dataFi: filters.dataFi,
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildNoticiesApiQuery(filters: NoticiesFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.dataInici) params.set('dataInici', filters.dataInici);
  if (filters.dataFi) params.set('dataFi', filters.dataFi);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveNoticiesFilters(filters: NoticiesFiltersState): number {
  return countActiveFilterValues({
    // El rang de dates compta com un sol filtre.
    data: filterRangeValue(filters.dataInici, filters.dataFi),
  });
}

export function hasActiveNoticiesFilters(filters: NoticiesFiltersState): boolean {
  return countActiveNoticiesFilters(filters) > 0;
}
