import type { MetodePagament } from 'shared';
import { countActiveFilterValues, filterRangeValue, mergeFilterParams } from './urlFilters';

export { todayInAppTimeZone } from './date';

// Filtre d'administradors: només els administradors, només els que no ho són
// o tots. L'estat d'admin viu al claim de Firebase, no a la base de dades.
export type AdminFilter = 'false' | 'true' | 'all';

export const ADMIN_FILTER_OPTIONS: { value: AdminFilter; label: string }[] = [
  { value: 'false', label: 'No administradors' },
  { value: 'true', label: 'Administradors' },
  { value: 'all', label: 'Tots' },
];

export type UsuarisFiltersState = {
  categoriaId: string;
  // Text buscat al nom i als cognoms.
  cerca: string;
  // Número de soci exacte (coincidència de tota la cadena).
  numeroSoci: string;
  entrenador: boolean;
  senseCategoria: boolean;
  // Text buscat al correu principal.
  email: string;
  // Administradors: només els admins, només els que no ho són o tots.
  admin: AdminFilter;
  // Mètode de pagament per defecte de l'usuari.
  metodePagamentDefecte: MetodePagament | '';
  dataNaixementInici: string;
  dataNaixementFi: string;
  dataInscripcioInici: string;
  dataInscripcioFi: string;
  dataBaixaInici: string;
  dataBaixaFi: string;
  dataAltaProvaInici: string;
  dataAltaProvaFi: string;
}

export const EMPTY_USUARIS_FILTERS: UsuarisFiltersState = {
  categoriaId: '',
  cerca: '',
  numeroSoci: '',
  entrenador: false,
  senseCategoria: false,
  email: '',
  admin: 'false',
  metodePagamentDefecte: '',
  dataNaixementInici: '',
  dataNaixementFi: '',
  dataInscripcioInici: '',
  dataInscripcioFi: '',
  dataBaixaInici: '',
  dataBaixaFi: '',
  dataAltaProvaInici: '',
  dataAltaProvaFi: '',
};

// Paràmetres que es guarden a la URL.
const FILTER_PARAM_KEYS = [
  'categoriaId',
  'cerca',
  'numeroSoci',
  'entrenador',
  'senseCategoria',
  'email',
  'admin',
  'metodePagamentDefecte',
  'dataNaixementInici',
  'dataNaixementFi',
  'dataInscripcioInici',
  'dataInscripcioFi',
  'dataBaixaInici',
  'dataBaixaFi',
  'dataAltaProvaInici',
  'dataAltaProvaFi',
] as const;

// Llegeix el filtre d'administradors de la URL.
function parseAdminFilter(value: string | null): AdminFilter {
  if (value === 'true') return 'true';
  if (value === 'all') return 'all';
  return 'false';
}

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parseUsuarisFilters(searchParams: URLSearchParams): UsuarisFiltersState {
  return {
    categoriaId: searchParams.get('categoriaId') ?? '',
    cerca: searchParams.get('cerca') ?? '',
    numeroSoci: searchParams.get('numeroSoci') ?? '',
    entrenador: searchParams.get('entrenador') === 'true',
    senseCategoria: searchParams.get('senseCategoria') === 'true',
    email: searchParams.get('email') ?? '',
    admin: parseAdminFilter(searchParams.get('admin')),
    metodePagamentDefecte: (searchParams.get('metodePagamentDefecte') ?? '') as MetodePagament | '',
    dataNaixementInici: searchParams.get('dataNaixementInici') ?? '',
    dataNaixementFi: searchParams.get('dataNaixementFi') ?? '',
    dataInscripcioInici: searchParams.get('dataInscripcioInici') ?? '',
    dataInscripcioFi: searchParams.get('dataInscripcioFi') ?? '',
    dataBaixaInici: searchParams.get('dataBaixaInici') ?? '',
    dataBaixaFi: searchParams.get('dataBaixaFi') ?? '',
    dataAltaProvaInici: searchParams.get('dataAltaProvaInici') ?? '',
    dataAltaProvaFi: searchParams.get('dataAltaProvaFi') ?? '',
  };
}

// Converteix l'estat dels filtres en els paràmetres de la URL (només els actius).
export function usuarisFiltersToSearchParams(filters: UsuarisFiltersState): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.categoriaId) params.set('categoriaId', filters.categoriaId);
  if (filters.cerca) params.set('cerca', filters.cerca);
  if (filters.numeroSoci) params.set('numeroSoci', filters.numeroSoci);
  if (filters.entrenador) params.set('entrenador', 'true');
  if (filters.senseCategoria) params.set('senseCategoria', 'true');
  if (filters.email) params.set('email', filters.email);
  // El filtre per defecte (no administradors) no s'envia: és el que fa el
  // backend quan no rep el paràmetre.
  if (filters.admin !== 'false') params.set('admin', filters.admin);
  if (filters.metodePagamentDefecte) params.set('metodePagamentDefecte', filters.metodePagamentDefecte);
  if (filters.dataNaixementInici) params.set('dataNaixementInici', filters.dataNaixementInici);
  if (filters.dataNaixementFi) params.set('dataNaixementFi', filters.dataNaixementFi);
  if (filters.dataInscripcioInici) params.set('dataInscripcioInici', filters.dataInscripcioInici);
  if (filters.dataInscripcioFi) params.set('dataInscripcioFi', filters.dataInscripcioFi);
  if (filters.dataBaixaInici) params.set('dataBaixaInici', filters.dataBaixaInici);
  if (filters.dataBaixaFi) params.set('dataBaixaFi', filters.dataBaixaFi);
  if (filters.dataAltaProvaInici) params.set('dataAltaProvaInici', filters.dataAltaProvaInici);
  if (filters.dataAltaProvaFi) params.set('dataAltaProvaFi', filters.dataAltaProvaFi);

  return params;
}

// Aplica els filtres al paràmetres de la URL conservant la resta de paràmetres.
export function mergeUsuarisFilters(
  searchParams: URLSearchParams,
  filters: UsuarisFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    categoriaId: filters.categoriaId,
    cerca: filters.cerca,
    numeroSoci: filters.numeroSoci,
    entrenador: filters.entrenador,
    senseCategoria: filters.senseCategoria,
    email: filters.email,
    // El filtre per defecte no s'escriu a la URL.
    admin: filters.admin === 'false' ? '' : filters.admin,
    metodePagamentDefecte: filters.metodePagamentDefecte,
    dataNaixementInici: filters.dataNaixementInici,
    dataNaixementFi: filters.dataNaixementFi,
    dataInscripcioInici: filters.dataInscripcioInici,
    dataInscripcioFi: filters.dataInscripcioFi,
    dataBaixaInici: filters.dataBaixaInici,
    dataBaixaFi: filters.dataBaixaFi,
    dataAltaProvaInici: filters.dataAltaProvaInici,
    dataAltaProvaFi: filters.dataAltaProvaFi,
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildUsuarisApiQuery(filters: UsuarisFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.categoriaId) params.set('categoriaId', filters.categoriaId);
  if (filters.cerca) params.set('cerca', filters.cerca);
  if (filters.numeroSoci) params.set('numeroSoci', filters.numeroSoci);
  if (filters.entrenador) params.set('entrenador', 'true');
  if (filters.senseCategoria) params.set('senseCategoria', 'true');
  if (filters.email) params.set('email', filters.email);
  // El filtre per defecte (no administradors) no s'envia: és el que fa el
  // backend quan no rep el paràmetre.
  if (filters.admin !== 'false') params.set('admin', filters.admin);
  if (filters.metodePagamentDefecte) params.set('metodePagamentDefecte', filters.metodePagamentDefecte);
  if (filters.dataNaixementInici) params.set('dataNaixementInici', filters.dataNaixementInici);
  if (filters.dataNaixementFi) params.set('dataNaixementFi', filters.dataNaixementFi);
  if (filters.dataInscripcioInici) params.set('dataInscripcioInici', filters.dataInscripcioInici);
  if (filters.dataInscripcioFi) params.set('dataInscripcioFi', filters.dataInscripcioFi);
  if (filters.dataBaixaInici) params.set('dataBaixaInici', filters.dataBaixaInici);
  if (filters.dataBaixaFi) params.set('dataBaixaFi', filters.dataBaixaFi);
  if (filters.dataAltaProvaInici) params.set('dataAltaProvaInici', filters.dataAltaProvaInici);
  if (filters.dataAltaProvaFi) params.set('dataAltaProvaFi', filters.dataAltaProvaFi);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveUsuarisFilters(filters: UsuarisFiltersState): number {
  return countActiveFilterValues({
    categoriaId: filters.categoriaId,
    cerca: filters.cerca,
    numeroSoci: filters.numeroSoci,
    entrenador: filters.entrenador,
    senseCategoria: filters.senseCategoria,
    email: filters.email,
    // El filtre per defecte no s'escriu a la URL.
    admin: filters.admin === 'false' ? '' : filters.admin,
    metodePagamentDefecte: filters.metodePagamentDefecte,
    // Cada rang de dates compta com un sol filtre.
    dataNaixement: filterRangeValue(filters.dataNaixementInici, filters.dataNaixementFi),
    dataInscripcio: filterRangeValue(filters.dataInscripcioInici, filters.dataInscripcioFi),
    dataBaixa: filterRangeValue(filters.dataBaixaInici, filters.dataBaixaFi),
    dataAltaProva: filterRangeValue(filters.dataAltaProvaInici, filters.dataAltaProvaFi),
  });
}

export function hasActiveUsuarisFilters(filters: UsuarisFiltersState): boolean {
  return countActiveUsuarisFilters(filters) > 0;
}
