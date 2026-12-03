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

// Compone la temporada (AAAA-AAAA) a partir de los dos años.
// Si solo hay un año, se compone igualmente (por ejemplo "2024-") para que la URL
// conserve lo que el usuario está escribiendo y el input no se vacíe al teclear.
// La temporada solo llega a la API cuando es completa y válida.
export function composeTemporada(anyInici: string, anyFi: string): string {
  if (!anyInici && !anyFi) return '';
  return `${anyInici}-${anyFi}`;
}

// Deja pasar solo los dígitos de un año (máximo 4). Se usa en los campos de año,
// donde el input es de texto para poder escribir libremente sin las restricciones
// del input type="number" del navegador.
export function sanitizeYear(value: string): string {
  return value.replace(/\D/g, '').slice(0, 4);
}

// Una temporada es válida cuando tiene los dos años y el final es el inicial + 1.
// El backend aplica la misma regla, pero el cliente no debe enviar temporadas a medias:
// el backend las rechaza con un error 400.
export function isValidTemporada(anyInici: string, anyFi: string): boolean {
  if (!/^\d{4}$/.test(anyInici) || !/^\d{4}$/.test(anyFi)) return false;
  return Number(anyFi) === Number(anyInici) + 1;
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

  // La temporada solo se envía cuando es completa y válida. Mientras el usuario
  // escribe los años, el filtro se omite en lugar de provocar un error 400.
  if (isValidTemporada(filters.temporadaAnyInici, filters.temporadaAnyFi)) {
    params.set('temporada', composeTemporada(filters.temporadaAnyInici, filters.temporadaAnyFi));
  }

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
