import type { QuotaTipus } from 'shared';
import { QUOTA_TIPUS_LABELS } from './quota-config-filters';

// Motiu dels pagaments antics: «Pagament de la quota 'LLICENCIA', categoria 'SUB_23',
// generada el dia '10/12/2026'». Els pagaments nous ja no hi inclouen la data.
const LEGACY_MOTIU = /^Pagament de la quota '([A-Z_]+)', categoria '([^']+)', generada el dia '([^']*)'$/;

/**
 * Neteja el motiu d'un pagament per mostrar-lo.
 *
 * Els pagaments creats abans del canvi de format tenien la data de generació
 * al final («…, generada el dia '10/12/2026'»). Aquí es treu i, si el motiu és
 * del format antic, es converteix al format actual («Quota «Llicència» · SUB_23»)
 * perquè tots els pagaments es mostrin igual.
 */
export function formatPagamentMotiu(motiu: string): string {
  const trimmed = motiu.trim();

  const legacy = LEGACY_MOTIU.exec(trimmed);
  if (legacy) {
    const tipus = legacy[1];
    const label = QUOTA_TIPUS_LABELS[tipus as QuotaTipus] ?? tipus;
    return `Quota «${label}» · ${legacy[2]}`;
  }

  // Cas genèric: s'elimina el sufix «, generada el dia '…'» si n'hi ha.
  return trimmed.replace(/,\s*generada el dia\s*'[^']*'\s*$/i, '').trim();
}
