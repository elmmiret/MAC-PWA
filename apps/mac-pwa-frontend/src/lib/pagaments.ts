import type { PagamentDetallDTO, QuotaTipus } from 'shared';
import { formatDate } from './format';
import { QUOTA_TIPUS_LABELS } from './quota-config-filters';

// Format del període facturat: AAAA-MM (p. ex. «2026-12»). És el mateix que
// valida el backend (`src/utils/periodes.ts`): el període és la clau de
// idempotència de la generació, i ha de ser inequívoc perquè el mateix soci no
// es facturi dues vegades pel mateix mes.
export const PERIODE_FACTURACIO_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// Exemple del format, per als textos de la interfície.
export const PERIODE_FACTURACIO_EXAMPLE = '2026-12';

/**
 * Indica si el període té el format AAAA-MM.
 */
export function isValidPeriodeFacturacio(value: string): boolean {
  return PERIODE_FACTURACIO_REGEX.test(value.trim());
}

// Concepte dels pagaments antics: «Pagament de la quota 'LLICENCIA', categoria 'SUB_23',
// generada el dia '10/12/2026'».
const LEGACY_CONCEPTE = /^Pagament de la quota '([A-Z_]+)', categoria '([^']+)', generada el dia '([^']*)'$/;

// Sufix de data que pot portar el concepte: el del backend («, generat el 11/12/2026»)
// o el del format antic («, generada el dia '10/12/2026'»).
const DATA_SUFFIX = /,\s*generat(?:a|o)?\s+el(?:\s+dia)?\s*'?[^',]*'?\s*$/i;

/**
 * Neteja el concepte d'un pagament per mostrar-lo.
 *
 * Tots els pagaments es mostren igual: el concepte es converteix al format actual
 * («Quota «Llicència» · SUB_23») i s'hi afegeix la data de generació, que es
 * pren sempre de `createdAt` (la del registre), tant si el concepte ja la duia
 * com si no (els pagaments antics només la duien dins del concepte).
 */
export function formatPagamentConcepte(concepte: string, createdAt?: string): string {
  const trimmed = concepte.trim();

  const legacy = LEGACY_CONCEPTE.exec(trimmed);
  let base: string;
  if (legacy) {
    const tipus = legacy[1];
    const label = QUOTA_TIPUS_LABELS[tipus as QuotaTipus] ?? tipus;
    base = `Quota «${label}» · ${legacy[2]}`;
  } else {
    // Cas genèric: s'elimina el sufix de data si n'hi ha.
    base = trimmed.replace(DATA_SUFFIX, '').trim();
  }

  if (!base) return '';
  if (!createdAt) return base;

  return `${base}, generat el ${formatDate(createdAt)}`;
}

// Els camps del detall d'un pagament, agrupats en seccions. Cada secció té el seu
// títol al diàleg.
//
// Els identificadors (l'id del rebut, el de l'usuari, el de la quota, el de la
// categoria, el de la remesa i el del rebut original) **no es mostren**: no són
// útils per a l'administrador i només ocupen espai.
export const PAGAMENT_DETALL_GROUPS = [
  {
    title: 'Pagament',
    fields: [
      'preu',
      'estat',
      'metodePagament',
      'periodeFacturacio',
      'numeroIntent',
      'tipusSequencia',
      'dataLimit',
      'dataPagament',
      'retornatEl',
      'motiuRetorn',
      'idExtremAExtrem',
      'concepte',
      'createdAt',
      'updatedAt',
    ],
  },
  {
    title: 'Usuari',
    fields: [
      'usuariNumeroSoci',
      'usuariNom',
      'usuariEmail',
      'usuariMetodePagamentDefecte',
      'usuariIban',
      'usuariNomTitularCompte',
      'usuariDniTitularCompte',
    ],
  },
  {
    title: 'Quota',
    fields: ['quotaConfigNom', 'quotaConfigTipus', 'quotaConfigPreuBase'],
  },
  {
    title: 'Categoria',
    fields: ['categoriaTipus'],
  },
  {
    title: 'Remesa SEPA',
    fields: ['remesaNom', 'remesaIdMissatge', 'remesaEstat'],
  },
] as const satisfies readonly { title: string; fields: readonly (keyof PagamentDetallDTO)[] }[];

// Els camps que es mostren al diàleg.
export type PagamentDetallCamp = (typeof PAGAMENT_DETALL_GROUPS)[number]['fields'][number];

// Etiquetes dels camps del detall d'un pagament. El patró és el mateix que el
// dels usuaris (`USUARI_FIELD_LABELS`): les claus són els camps que es mostren,
// de manera que no es pot oblidar etiquetar-ne cap.
export const PAGAMENT_DETALL_LABELS = {
  preu: 'Import',
  estat: 'Estat',
  metodePagament: 'Mètode de pagament',
  periodeFacturacio: 'Període facturat',
  numeroIntent: 'Intent',
  tipusSequencia: 'Seqüència SEPA',
  dataLimit: 'Venciment',
  dataPagament: 'Pagat el',
  retornatEl: 'Retornat el',
  motiuRetorn: 'Motiu del retorn',
  idExtremAExtrem: 'Referència SEPA',
  concepte: 'Concepte',
  createdAt: 'Creat',
  updatedAt: 'Darrera actualització',
  usuariNumeroSoci: 'Número de soci',
  usuariNom: 'Nom',
  usuariEmail: 'Correu',
  usuariMetodePagamentDefecte: 'Mètode per defecte',
  usuariIban: 'IBAN',
  usuariNomTitularCompte: 'Titular del compte',
  usuariDniTitularCompte: 'DNI/NIE del titular',
  quotaConfigNom: 'Quota',
  quotaConfigTipus: 'Tipus de quota',
  quotaConfigPreuBase: 'Preu base de la quota',
  categoriaTipus: 'Categoria',
  remesaNom: 'Remesa',
  remesaIdMissatge: 'MsgId de la remesa',
  remesaEstat: 'Estat de la remesa',
} satisfies Record<PagamentDetallCamp, string>;
