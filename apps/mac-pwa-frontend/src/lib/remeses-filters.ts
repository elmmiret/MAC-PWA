import type { RemesaEstat } from 'shared';
import { countActiveFilterValues, filterRangeValue, mergeFilterParams } from './urlFilters';

// Estat d'una remesa (han de coincidir amb l'enum TEstatRemesa de Prisma).
export const REMESA_ESTATS: readonly RemesaEstat[] = ['GENERADA', 'ENVIADA', 'CONCILIADA', 'ANULLADA'];

export const REMESA_ESTAT_LABELS: Record<RemesaEstat, string> = {
  GENERADA: 'Generada',
  ENVIADA: 'Enviada',
  CONCILIADA: 'Conciliada',
  ANULLADA: 'Anul·lada',
};

// Selector principal d'estat: totes les remeses o només un dels estats.
export type RemesaEstatSelector = 'tots' | RemesaEstat;

export const REMESA_ESTAT_SELECTOR_OPTIONS: { value: RemesaEstatSelector; label: string }[] = [
  { value: 'tots', label: 'Totes' },
  { value: 'GENERADA', label: 'Generades' },
  { value: 'ENVIADA', label: 'Enviades' },
  { value: 'CONCILIADA', label: 'Conciliades' },
  { value: 'ANULLADA', label: 'Anul·lades' },
];

export type RemesesFiltersState = {
  // Estat seleccionat al filtre principal.
  estat: RemesaEstatSelector;
  // Text buscat al nom de la remesa o al seu identificador de missatge.
  cerca: string;
  // Rang de dates de cobrament.
  dataCobramentInici: string;
  dataCobramentFi: string;
  // Rang de dates de creació de la remesa.
  createdAtInici: string;
  createdAtFi: string;
  // Rang de dates d'enviament al banc.
  enviatElInici: string;
  enviatElFi: string;
};

export const EMPTY_REMESES_FILTERS: RemesesFiltersState = {
  estat: 'tots',
  cerca: '',
  dataCobramentInici: '',
  dataCobramentFi: '',
  createdAtInici: '',
  createdAtFi: '',
  enviatElInici: '',
  enviatElFi: '',
};

// Paràmetres que es guarden a la URL.
const FILTER_PARAM_KEYS = [
  'estat',
  'cerca',
  'dataCobramentInici',
  'dataCobramentFi',
  'createdAtInici',
  'createdAtFi',
  'enviatElInici',
  'enviatElFi',
] as const;

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parseRemesesFilters(searchParams: URLSearchParams): RemesesFiltersState {
  const estatParam = searchParams.get('estat');
  const estat: RemesaEstatSelector = REMESA_ESTATS.includes(estatParam as RemesaEstat)
    ? (estatParam as RemesaEstat)
    : 'tots';

  return {
    estat,
    cerca: searchParams.get('cerca') ?? '',
    dataCobramentInici: searchParams.get('dataCobramentInici') ?? '',
    dataCobramentFi: searchParams.get('dataCobramentFi') ?? '',
    createdAtInici: searchParams.get('createdAtInici') ?? '',
    createdAtFi: searchParams.get('createdAtFi') ?? '',
    enviatElInici: searchParams.get('enviatElInici') ?? '',
    enviatElFi: searchParams.get('enviatElFi') ?? '',
  };
}

// Aplica els filtres als paràmetres de la URL conservant la resta de paràmetres.
export function mergeRemesesFilters(
  searchParams: URLSearchParams,
  filters: RemesesFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    // 'tots' és el valor per defecte i no s'escriu a la URL.
    estat: filters.estat === 'tots' ? '' : filters.estat,
    cerca: filters.cerca,
    dataCobramentInici: filters.dataCobramentInici,
    dataCobramentFi: filters.dataCobramentFi,
    createdAtInici: filters.createdAtInici,
    createdAtFi: filters.createdAtFi,
    enviatElInici: filters.enviatElInici,
    enviatElFi: filters.enviatElFi,
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildRemesesApiQuery(filters: RemesesFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.estat !== 'tots') params.set('estat', filters.estat);
  if (filters.cerca) params.set('cerca', filters.cerca);
  if (filters.dataCobramentInici) params.set('dataCobramentInici', filters.dataCobramentInici);
  if (filters.dataCobramentFi) params.set('dataCobramentFi', filters.dataCobramentFi);
  if (filters.createdAtInici) params.set('createdAtInici', filters.createdAtInici);
  if (filters.createdAtFi) params.set('createdAtFi', filters.createdAtFi);
  if (filters.enviatElInici) params.set('enviatElInici', filters.enviatElInici);
  if (filters.enviatElFi) params.set('enviatElFi', filters.enviatElFi);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveRemesesFilters(filters: RemesesFiltersState): number {
  return countActiveFilterValues({
    cerca: filters.cerca,
    // Cada rang de dates compta com un sol filtre.
    dataCobrament: filterRangeValue(filters.dataCobramentInici, filters.dataCobramentFi),
    createdAt: filterRangeValue(filters.createdAtInici, filters.createdAtFi),
    enviatEl: filterRangeValue(filters.enviatElInici, filters.enviatElFi),
  });
}

export function hasActiveRemesesFilters(filters: RemesesFiltersState): boolean {
  return countActiveRemesesFilters(filters) > 0;
}
