import type { CategoriaTipus, DiesSetmana } from 'shared';

// Tipus de categoria disponibles (han de coincidir amb l'enum TCategoria de Prisma).
export const CATEGORIA_TIPUS: readonly CategoriaTipus[] = [
  'SUB_8',
  'SUB_10',
  'SUB_12',
  'SUB_14',
  'SUB_16',
  'SUB_18',
  'SUB_20',
  'SUB_23',
  'SENIOR',
  'MASTER',
  'G_A_S',
  'INDIVIDUAL',
  'NO_ATLETA',
];

export const CATEGORIA_TIPUS_LABELS: Record<CategoriaTipus, string> = {
  SUB_8: 'Sub 8',
  SUB_10: 'Sub 10',
  SUB_12: 'Sub 12',
  SUB_14: 'Sub 14',
  SUB_16: 'Sub 16',
  SUB_18: 'Sub 18',
  SUB_20: 'Sub 20',
  SUB_23: 'Sub 23',
  SENIOR: 'Sènior',
  MASTER: 'Màster',
  G_A_S: 'Grup A-S',
  INDIVIDUAL: 'Individual',
  NO_ATLETA: 'No atleta',
};

// Categories que tenen anys de naixement calculats automàticament pel backend
// (CATEGORIES_OFICIALS). Les altres es queden amb anyNaixement buit.
export const CATEGORIES_OFICIALS: readonly CategoriaTipus[] = [
  'SUB_8',
  'SUB_10',
  'SUB_12',
  'SUB_14',
  'SUB_16',
  'SUB_18',
  'SUB_20',
  'SUB_23',
  'SENIOR',
  'MASTER',
];

// Dies d'activitat, sempre en l'ordre canònic de la setmana. `short` és l'abreviatura
// que es mostra dins de cada bola del selector i a la llista de dies en text
// (Dl, Dt, Dm, Dj, Dv).
export const DIES_SETMANA: readonly { value: DiesSetmana; label: string; short: string }[] = [
  { value: 'DILLUNS', label: 'Dilluns', short: 'Dl' },
  { value: 'DIMARTS', label: 'Dimarts', short: 'Dt' },
  { value: 'DIMECRES', label: 'Dimecres', short: 'Dm' },
  { value: 'DIJOUS', label: 'Dijous', short: 'Dj' },
  { value: 'DIVENDRES', label: 'Divendres', short: 'Dv' },
];

/**
 * Anys de naixement d'una categoria, en forma de rang (p. ex. «2016–2019»).
 *
 * Els anys d'una categoria són molts i seguits: enumerar-los ocuparia tota la
 * cel·la. El rang va de l'any més petit al més gran.
 */
export function formatAnysNaixement(anys: number[]): string {
  if (anys.length === 0) return '—';

  const ordenats = [...anys].sort((a, b) => a - b);
  const primer = ordenats[0]!;
  const ultim = ordenats[ordenats.length - 1]!;

  return primer === ultim ? String(primer) : `${primer}–${ultim}`;
}

export function getCategoriaTipusLabel(tipus: string): string {
  return CATEGORIA_TIPUS_LABELS[tipus as CategoriaTipus] ?? tipus;
}
