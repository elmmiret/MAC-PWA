import type { QuotaTipus } from 'shared';
import { countActiveFilterValues, mergeFilterParams } from './urlFilters';

// Tipus de quota disponibles (han de coincidir amb l'enum TQuota de Prisma).
export const QUOTA_TIPUS: readonly QuotaTipus[] = ['LLICENCIA', 'ACTIVITAT', 'COMPETICIO', 'SOCI'];

export const QUOTA_TIPUS_LABELS: Record<QuotaTipus, string> = {
  LLICENCIA: 'Llicència',
  ACTIVITAT: 'Activitat',
  COMPETICIO: 'Competició',
  SOCI: 'Soci',
};

// Estat de les quotes: actives, inactives o totes.
export type ActivaFilter = 'actives' | 'inactives' | 'all';

export const ACTIVA_FILTERS: { value: ActivaFilter; label: string }[] = [
  { value: 'actives', label: 'Actives' },
  { value: 'inactives', label: 'Inactives' },
  { value: 'all', label: 'Totes' },
];

export type QuotaConfigFiltersState = {
  activa: ActivaFilter;
  categoriaId: string;
  // Text buscat dins del nom de la quota.
  nom: string;
  tipus: string;
  // Any inicial i final de la temporada (el final ha de ser l'inicial + 1).
  temporadaAnyInici: string;
  temporadaAnyFi: string;
  preuMinim: string;
}

export const EMPTY_QUOTA_CONFIG_FILTERS: QuotaConfigFiltersState = {
  activa: 'actives',
  categoriaId: '',
  nom: '',
  tipus: '',
  temporadaAnyInici: '',
  temporadaAnyFi: '',
  preuMinim: '',
};

const FILTER_PARAM_KEYS = [
  'activa',
  'categoriaId',
  'nom',
  'tipus',
  'temporada',
  'preuMinim',
] as const;

// Converteix els paràmetres de la URL en l'estat dels filtres.
export function parseQuotaConfigFilters(searchParams: URLSearchParams): QuotaConfigFiltersState {
  const temporada = searchParams.get('temporada') ?? '';
  const [anyInici = '', anyFi = ''] = temporada.split('-');

  const activaParam = searchParams.get('activa');
  const activa: ActivaFilter = activaParam === 'inactives' || activaParam === 'all' ? activaParam : 'actives';

  return {
    activa,
    categoriaId: searchParams.get('categoriaId') ?? '',
    nom: searchParams.get('nom') ?? '',
    tipus: searchParams.get('tipus') ?? '',
    temporadaAnyInici: anyInici,
    temporadaAnyFi: anyFi,
    preuMinim: searchParams.get('preuMinim') ?? '',
  };
}

// Compone la temporada (AAAA-AAAA) a partir dels dos anys.
export function composeTemporada(anyInici: string, anyFi: string): string {
  if (!anyInici || !anyFi) return '';
  return `${anyInici}-${anyFi}`;
}

// Aplica els filtres als paràmetres de la URL conservant la resta de paràmetres.
export function mergeQuotaConfigFilters(
  searchParams: URLSearchParams,
  filters: QuotaConfigFiltersState,
): URLSearchParams {
  return mergeFilterParams(searchParams, FILTER_PARAM_KEYS, {
    // 'actives' és el valor per defecte i no s'escriu a la URL.
    // 'all' sí s'escriu: si s'ometria, el valor per defecte seria 'actives'.
    activa: filters.activa === 'actives' ? '' : filters.activa,
    categoriaId: filters.categoriaId,
    nom: filters.nom,
    tipus: filters.tipus,
    temporada: composeTemporada(filters.temporadaAnyInici, filters.temporadaAnyFi),
    preuMinim: filters.preuMinim,
  });
}

// Query string per a l'API amb els filtres actius i el límit de pàgina.
export function buildQuotaConfigsApiQuery(filters: QuotaConfigFiltersState, limit: number): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (filters.activa === 'actives') params.set('activa', 'actives');
  if (filters.activa === 'inactives') params.set('activa', 'inactives');
  if (filters.categoriaId) params.set('categoriaId', filters.categoriaId);
  if (filters.nom) params.set('nom', filters.nom);
  if (filters.tipus) params.set('tipus', filters.tipus);

  const temporada = composeTemporada(filters.temporadaAnyInici, filters.temporadaAnyFi);
  if (temporada) params.set('temporada', temporada);

  if (filters.preuMinim) params.set('preuMinim', filters.preuMinim);

  return `?${params.toString()}`;
}

// Número de filtres actius (per mostrar-ho al botó del panell).
export function countActiveQuotaConfigFilters(filters: QuotaConfigFiltersState): number {
  return countActiveFilterValues({
    categoriaId: filters.categoriaId,
    nom: filters.nom,
    tipus: filters.tipus,
    temporadaAnyInici: filters.temporadaAnyInici,
    temporadaAnyFi: filters.temporadaAnyFi,
    preuMinim: filters.preuMinim,
  });
}
