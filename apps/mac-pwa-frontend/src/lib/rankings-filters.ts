import { countActiveFilterValues, mergeFilterParams } from './urlFilters';

// Sexe del ranking (ha de coincidir amb l'enum TSexe de Prisma).
export type RankingSexe = 'M' | 'F';

export const RANKING_SEXE_LABELS: Record<RankingSexe, string> = {
  M: 'Masculí',
  F: 'Femení',
};

// Tipus de prova (han de coincidir amb l'enum TProva de Prisma). El paquet
// `shared` només exporta tipus, així que les etiquetes viuen aquí (el backend
// en té la seva còpia a src/config/prova-tipos.ts).
export type ProvaTipus = 'CURSES_PISTA' | 'CURSES_FORA_PISTA' | 'SALTS' | 'LLANÇAMENTS' | 'COMBINADES';

export const PROVA_TIPUS_LABELS: Record<ProvaTipus, string> = {
  CURSES_PISTA: 'Curses de pista',
  CURSES_FORA_PISTA: 'Curses fora de pista',
  SALTS: 'Salts',
  LLANÇAMENTS: 'Llançaments',
  COMBINADES: 'Combinades',
};

// Els tipus en l'ordre de l'enum, per als desplegables.
export const PROVA_TIPUS_VALORS: readonly ProvaTipus[] = [
  'CURSES_PISTA',
  'CURSES_FORA_PISTA',
  'SALTS',
  'LLANÇAMENTS',
  'COMBINADES',
];

export type RankingsFiltersState = {
  // Text buscat al nom del ranking.
  nom: string;
  // Id de la categoria del ranking.
  categoriaId: string;
  // Sexe del ranking (buit = tots).
  sexe: RankingSexe | '';
  // Tipus de prova del ranking (buit = tots).
  tipus: ProvaTipus | '';
};

export const EMPTY_RANKINGS_FILTERS: RankingsFiltersState = {
  nom: '',
  categoriaId: '',
  sexe: '',
  tipus: '',
};

// Paràmetres que es guarden a la URL.
const FILTER_PARAM_KEYS = ['nom', 'categoriaId', 'sexe', 'tipus'] as const;

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parseRankingsFilters(searchParams: URLSearchParams): RankingsFiltersState {
  const sexeParam = searchParams.get('sexe');
  const sexe: RankingSexe | '' = sexeParam === 'M' || sexeParam === 'F' ? sexeParam : '';

  const tipusParam = searchParams.get('tipus');
  const tipus: ProvaTipus | '' = PROVA_TIPUS_VALORS.includes(tipusParam as ProvaTipus)
    ? (tipusParam as ProvaTipus)
    : '';

  return {
    nom: searchParams.get('nom') ?? '',
    categoriaId: searchParams.get('categoriaId') ?? '',
    sexe,
    tipus,
  };
}

// Aplica els filtres als paràmetres de la URL conservant la resta de paràmetres.
export function mergeRankingsFilters(
  searchParams: URLSearchParams,
  filters: RankingsFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    nom: filters.nom,
    categoriaId: filters.categoriaId,
    sexe: filters.sexe,
    tipus: filters.tipus,
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildRankingsApiQuery(filters: RankingsFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.nom) params.set('nom', filters.nom);
  if (filters.categoriaId) params.set('categoriaId', filters.categoriaId);
  if (filters.sexe) params.set('sexe', filters.sexe);
  if (filters.tipus) params.set('tipus', filters.tipus);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveRankingsFilters(filters: RankingsFiltersState): number {
  return countActiveFilterValues({
    nom: filters.nom,
    categoriaId: filters.categoriaId,
    sexe: filters.sexe,
    tipus: filters.tipus,
  });
}

export function hasActiveRankingsFilters(filters: RankingsFiltersState): boolean {
  return countActiveRankingsFilters(filters) > 0;
}

// Format esperat de la marca segons el tipus de la prova (el backend té la seva
// còpia a src/utils/ranking/marca.ts).
export function formatEsperatMarca(tipus: ProvaTipus): string {
  if (tipus === 'CURSES_PISTA' || tipus === 'CURSES_FORA_PISTA') return `1'23"45`;
  if (tipus === 'SALTS' || tipus === 'LLANÇAMENTS') return '2,35';
  return '3500';
}

// Unitat de la marca (buida en els temps).
export function unitatMarca(tipus: ProvaTipus): string {
  if (tipus === 'CURSES_PISTA' || tipus === 'CURSES_FORA_PISTA') return '';
  if (tipus === 'SALTS' || tipus === 'LLANÇAMENTS') return 'm';
  return 'p';
}

// Temps: minuts (') segons (") i centèsimes. També s'accepten el dos punts
// com a separador de minuts i el punt o la coma com a separador de centèsimes.
const RE_CURSES = /^(?:(\d{1,3})\s*['′:]\s*)?(\d{1,2})\s*(?:["″’]\s*(\d{1,2})|[.,](\d{1,2}))?$/;

// Distància: metres amb a molt dos decimals (2,35 -> 235 cm).
const RE_DISTANCIA = /^(\d{1,3})(?:[.,](\d{1,2}))?$/;

// Punts: nombre enter (3500 -> 3500 punts).
const RE_PUNTS = /^\d{1,6}$/;

// Valida el format de la marca escrita per l'administrador. El backend ho
// comprova també, però així l'error apareix sense anar al servidor.
export function isValidMarca(tipus: ProvaTipus, valor: string): boolean {
  const net = valor.trim();
  if (!net) return false;

  if (tipus === 'CURSES_PISTA' || tipus === 'CURSES_FORA_PISTA') {
    const coincideix = RE_CURSES.exec(net);
    if (!coincideix) return false;
    const segons = Number(coincideix[2]);
    const centesimes = Number(coincideix[3] ?? coincideix[4] ?? 0);
    return segons <= 59 && centesimes <= 99;
  }

  if (tipus === 'SALTS' || tipus === 'LLANÇAMENTS') {
    return RE_DISTANCIA.test(net.replace(/\s*m(etres)?\.?$/i, '').trim());
  }

  return RE_PUNTS.test(net);
}
