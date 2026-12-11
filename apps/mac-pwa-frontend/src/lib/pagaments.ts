import type { QuotaTipus } from 'shared';
import { formatDate } from './format';
import { QUOTA_TIPUS_LABELS } from './quota-config-filters';

// Motiu dels pagaments antics: «Pagament de la quota 'LLICENCIA', categoria 'SUB_23',
// generada el dia '10/12/2026'».
const LEGACY_MOTIU = /^Pagament de la quota '([A-Z_]+)', categoria '([^']+)', generada el dia '([^']*)'$/;

// Sufix de data que pot portar el motiu: el del backend («, generat el 11/12/2026»)
// o el del format antic («, generada el dia '10/12/2026'»).
const DATA_SUFFIX = /,\s*generat(?:a|o)?\s+el(?:\s+dia)?\s*'?[^',]*'?\s*$/i;

/**
 * Neteja el motiu d'un pagament per mostrar-lo.
 *
 * Tots els pagaments es mostren igual: el motiu es converteix al format actual
 * («Quota «Llicència» · SUB_23») i s'hi afegeix la data de generació, que es
 * pren sempre de `createdAt` (la del registre), tant si el motiu ja la duia com
 * si no (els pagaments antics només la duien dins del motiu).
 */
export function formatPagamentMotiu(motiu: string, createdAt?: string): string {
  const trimmed = motiu.trim();

  const legacy = LEGACY_MOTIU.exec(trimmed);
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
