import type { MetodePagament, PagamentEstat, PagamentsPaginatsFiltersDTO, QuotaTipus } from 'shared';
import { countActiveFilterValues, filterRangeValue, mergeFilterParams } from './urlFilters';
import { isValidPeriodeFacturacio } from './pagaments';

// Estat dels pagaments (han de coincidir amb l'enum TEstat de Prisma).
export const PAGAMENT_ESTATS: readonly PagamentEstat[] = [
  'PENDENT',
  'EN_REMESA',
  'PAGAT',
  'RETORNAT',
  'ANULLAT',
];

export const PAGAMENT_ESTAT_LABELS: Record<PagamentEstat, string> = {
  PENDENT: 'Pendent',
  EN_REMESA: 'En remesa',
  PAGAT: 'Pagat',
  RETORNAT: 'Retornat',
  ANULLAT: 'Anul·lat',
};

// Selector principal d'estat: tots els pagaments o només un dels tres estats.
export type EstatSelector = 'tots' | PagamentEstat;

export const ESTAT_SELECTOR_OPTIONS: { value: EstatSelector; label: string }[] = [
  { value: 'tots', label: 'Tots' },
  { value: 'PENDENT', label: 'Pendent' },
  { value: 'EN_REMESA', label: 'En remesa' },
  { value: 'PAGAT', label: 'Pagat' },
  { value: 'RETORNAT', label: 'Retornat' },
  { value: 'ANULLAT', label: 'Anul·lat' },
];

// Mètodes de pagament d'un rebut (han de coincidir amb l'enum TMetodePagament
// de Prisma).
export const METODE_PAGAMENT_OPTIONS: { value: MetodePagament; label: string }[] = [
  { value: 'SEPA', label: 'SEPA (domiciliació)' },
  { value: 'EFECTIU', label: 'Efectiu' },
  { value: 'BIZUM', label: 'Bizum' },
  { value: 'TRANSFERENCIA', label: 'Transferència' },
];

export type PagamentsFiltersState = {
  // Estat seleccionat al filtre principal.
  estat: EstatSelector;
  // Text buscat al nom i als cognoms de l'usuari.
  cerca: string;
  // Número de soci exacte de l'usuari (coincidència de tota la cadena).
  numeroSoci: string;
  // Referència SEPA del rebut (EndToEndId).
  referencia: string;
  // Categoria de la quota config del pagament.
  categoriaId: string;
  // Tipus de la quota del pagament.
  tipus: QuotaTipus | '';
  // Mètode de pagament del rebut.
  metodePagament: MetodePagament | '';
  // Període facturat del rebut (AAAA-MM).
  periodeFacturacio: string;
  // Remesa SEPA on ha entrat el rebut (identificador exacte; l'usen els
  // diàlegs de remesa per obrir els rebuts d'una remesa concreta).
  remesaId: string;
  // Nom de la remesa on ha entrat el rebut (coincidència parcial).
  remesaNom: string;
  preuMinim: string;
  preuMaxim: string;
  // Rang de dates de creació del pagament.
  dataCreacioInici: string;
  dataCreacioFi: string;
  // Rang de dates de pagament.
  dataPagamentInici: string;
  dataPagamentFi: string;
  // Rang de dates de venciment.
  dataLimitInici: string;
  dataLimitFi: string;
  // Només els pagaments el venciment dels quals ja ha passat.
  vencuts: boolean;
  // Usuari exacte del pagament. El diàleg de pagaments d'un usuari el fixa; a la
  // pàgina sempre és buit (no forma part dels paràmetres de la URL).
  usuariId: string;
};

export const EMPTY_PAGAMENTS_FILTERS: PagamentsFiltersState = {
  estat: 'tots',
  cerca: '',
  numeroSoci: '',
  referencia: '',
  categoriaId: '',
  tipus: '',
  metodePagament: '',
  periodeFacturacio: '',
  remesaId: '',
  remesaNom: '',
  preuMinim: '',
  preuMaxim: '',
  dataCreacioInici: '',
  dataCreacioFi: '',
  dataPagamentInici: '',
  dataPagamentFi: '',
  dataLimitInici: '',
  dataLimitFi: '',
  vencuts: false,
  usuariId: '',
};

// Paràmetres que es guarden a la URL.
const FILTER_PARAM_KEYS = [
  'estat',
  'cerca',
  'numeroSoci',
  'referencia',
  'categoriaId',
  'tipus',
  'metodePagament',
  'periodeFacturacio',
  'remesaId',
  'remesaNom',
  'preuMinim',
  'preuMaxim',
  'dataCreacioInici',
  'dataCreacioFi',
  'dataPagamentInici',
  'dataPagamentFi',
  'dataLimitInici',
  'dataLimitFi',
  'vencuts',
] as const;

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parsePagamentsFilters(searchParams: URLSearchParams): PagamentsFiltersState {
  const estatParam = searchParams.get('estat');
  const estat: EstatSelector = PAGAMENT_ESTATS.includes(estatParam as PagamentEstat)
    ? (estatParam as PagamentEstat)
    : 'tots';

  const tipusParam = searchParams.get('tipus');
  const tipus: QuotaTipus | '' =
    tipusParam === 'LLICENCIA' || tipusParam === 'ACTIVITAT' || tipusParam === 'COMPETICIO' || tipusParam === 'SOCI'
      ? tipusParam
      : '';

  const metodeParam = searchParams.get('metodePagament');
  const metodePagament: MetodePagament | '' =
    METODE_PAGAMENT_OPTIONS.some((opcio) => opcio.value === metodeParam)
      ? (metodeParam as MetodePagament)
      : '';

  return {
    estat,
    cerca: searchParams.get('cerca') ?? '',
    numeroSoci: searchParams.get('numeroSoci') ?? '',
    referencia: searchParams.get('referencia') ?? '',
    categoriaId: searchParams.get('categoriaId') ?? '',
    tipus,
    metodePagament,
    periodeFacturacio: searchParams.get('periodeFacturacio') ?? '',
    remesaId: searchParams.get('remesaId') ?? '',
    remesaNom: searchParams.get('remesaNom') ?? '',
    preuMinim: searchParams.get('preuMinim') ?? '',
    preuMaxim: searchParams.get('preuMaxim') ?? '',
    dataCreacioInici: searchParams.get('dataCreacioInici') ?? '',
    dataCreacioFi: searchParams.get('dataCreacioFi') ?? '',
    dataPagamentInici: searchParams.get('dataPagamentInici') ?? '',
    dataPagamentFi: searchParams.get('dataPagamentFi') ?? '',
    dataLimitInici: searchParams.get('dataLimitInici') ?? '',
    dataLimitFi: searchParams.get('dataLimitFi') ?? '',
    vencuts: searchParams.get('vencuts') === 'true',
    // El filtre per usuari no viu a la URL: només el diàleg de pagaments d'un
    // usuari el fixa.
    usuariId: '',
  };
}

// Aplica els filtres als paràmetres de la URL conservant la resta de paràmetres.
export function mergePagamentsFilters(
  searchParams: URLSearchParams,
  filters: PagamentsFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    // 'tots' és el valor per defecte i no s'escriu a la URL.
    estat: filters.estat === 'tots' ? '' : filters.estat,
    cerca: filters.cerca,
    numeroSoci: filters.numeroSoci,
    referencia: filters.referencia,
    categoriaId: filters.categoriaId,
    tipus: filters.tipus,
    metodePagament: filters.metodePagament,
    periodeFacturacio: filters.periodeFacturacio,
    remesaId: filters.remesaId,
    remesaNom: filters.remesaNom,
    preuMinim: filters.preuMinim,
    preuMaxim: filters.preuMaxim,
    dataCreacioInici: filters.dataCreacioInici,
    dataCreacioFi: filters.dataCreacioFi,
    dataPagamentInici: filters.dataPagamentInici,
    dataPagamentFi: filters.dataPagamentFi,
    dataLimitInici: filters.dataLimitInici,
    dataLimitFi: filters.dataLimitFi,
    // El filtre només s'escriu a la URL quan està activat.
    vencuts: filters.vencuts ? 'true' : '',
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildPagamentsApiQuery(filters: PagamentsFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.estat !== 'tots') params.set('estat', filters.estat);
  if (filters.cerca) params.set('cerca', filters.cerca);
  if (filters.numeroSoci) params.set('numeroSoci', filters.numeroSoci);
  if (filters.referencia) params.set('referencia', filters.referencia);
  if (filters.categoriaId) params.set('categoriaId', filters.categoriaId);
  if (filters.tipus) params.set('tipus', filters.tipus);
  if (filters.metodePagament) params.set('metodePagament', filters.metodePagament);
  // El període només s'envia si té el format AAAA-MM: mentre l'administrador
  // l'escriu, el backend el rebutjaria amb un HTTP 400.
  if (filters.periodeFacturacio && isValidPeriodeFacturacio(filters.periodeFacturacio)) {
    params.set('periodeFacturacio', filters.periodeFacturacio.trim());
  }
  if (filters.remesaId) params.set('remesaId', filters.remesaId);
  if (filters.remesaNom) params.set('remesaNom', filters.remesaNom);
  if (filters.preuMinim) params.set('preuMinim', filters.preuMinim);
  if (filters.preuMaxim) params.set('preuMaxim', filters.preuMaxim);
  if (filters.dataCreacioInici) params.set('dataCreacioInici', filters.dataCreacioInici);
  if (filters.dataCreacioFi) params.set('dataCreacioFi', filters.dataCreacioFi);
  if (filters.dataPagamentInici) params.set('dataPagamentInici', filters.dataPagamentInici);
  if (filters.dataPagamentFi) params.set('dataPagamentFi', filters.dataPagamentFi);
  if (filters.dataLimitInici) params.set('dataLimitInici', filters.dataLimitInici);
  if (filters.dataLimitFi) params.set('dataLimitFi', filters.dataLimitFi);
  if (filters.vencuts) params.set('vencuts', 'true');
  if (filters.usuariId) params.set('usuariId', filters.usuariId);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
// El filtre per remesa que es compta és el del NOM (l'únic amb un control a la
// pantalla). El remesaId és programàtic — el fixen els diàlegs de remesa — i no
// es compta, igual que l'usuariId.
export function countActivePagamentsFilters(filters: PagamentsFiltersState): number {
  return countActiveFilterValues({
    cerca: filters.cerca,
    numeroSoci: filters.numeroSoci,
    referencia: filters.referencia,
    categoriaId: filters.categoriaId,
    tipus: filters.tipus,
    metodePagament: filters.metodePagament,
    periodeFacturacio: filters.periodeFacturacio,
    remesaNom: filters.remesaNom,
    preuMinim: filters.preuMinim,
    preuMaxim: filters.preuMaxim,
    // Cada rang de dates compta com un sol filtre.
    dataCreacio: filterRangeValue(filters.dataCreacioInici, filters.dataCreacioFi),
    dataPagament: filterRangeValue(filters.dataPagamentInici, filters.dataPagamentFi),
    dataLimit: filterRangeValue(filters.dataLimitInici, filters.dataLimitFi),
    vencuts: filters.vencuts ? 'true' : '',
  });
}

export function hasActivePagamentsFilters(filters: PagamentsFiltersState): boolean {
  return countActivePagamentsFilters(filters) > 0;
}

// Converteix l'estat dels filtres en el DTO de filtres que espera el backend
// (per a les accions massives que es resolen al servidor).
export function toPagamentsFiltersDto(filters: PagamentsFiltersState): PagamentsPaginatsFiltersDTO {
  const dto: PagamentsPaginatsFiltersDTO = {};

  // 'tots' no és un filtre: no s'envia.
  if (filters.estat !== 'tots') dto.estat = filters.estat;
  if (filters.cerca) dto.cerca = filters.cerca;
  if (filters.numeroSoci) dto.numeroSoci = filters.numeroSoci;
  if (filters.referencia) dto.referencia = filters.referencia;
  if (filters.categoriaId) dto.categoriaId = filters.categoriaId;
  if (filters.tipus) dto.tipus = filters.tipus;
  if (filters.metodePagament) dto.metodePagament = filters.metodePagament;
  if (filters.periodeFacturacio) dto.periodeFacturacio = filters.periodeFacturacio;
  if (filters.remesaId) dto.remesaId = filters.remesaId;
  if (filters.remesaNom) dto.remesaNom = filters.remesaNom;
  if (filters.preuMinim) dto.preuMinim = Number(filters.preuMinim);
  if (filters.preuMaxim) dto.preuMaxim = Number(filters.preuMaxim);
  if (filters.dataCreacioInici) dto.dataCreacioInici = filters.dataCreacioInici;
  if (filters.dataCreacioFi) dto.dataCreacioFi = filters.dataCreacioFi;
  if (filters.dataPagamentInici) dto.dataPagamentInici = filters.dataPagamentInici;
  if (filters.dataPagamentFi) dto.dataPagamentFi = filters.dataPagamentFi;
  if (filters.vencuts) dto.vencuts = true;
  if (filters.usuariId) dto.usuariId = filters.usuariId;

  return dto;
}
