// Imports del fitxer SEPA: es calculen sempre en cèntims enters perquè les
// sumes no acumulin errors de coma flotant.

/**
 * Converteix un import en euros a cèntims enters.
 * L'arrodoniment és el que fa el «round half up» (0,145 → 15 cèntims).
 */
export function toCents(importe: number): number {
    if (!Number.isFinite(importe)) {
        throw new Error(`L'import no és un número vàlid: ${importe}`);
    }

    return Math.round((importe + Number.EPSILON) * 100);
}

/**
 * Converteix cèntims enters en el text de l'import amb dos decimals
 * (4510 → «45.10»). És el format que espera el fitxer SEPA.
 */
export function formatCents(cents: number): string {
    return (cents / 100).toFixed(2);
}

/**
 * Format l'import en euros amb dos decimals (45.1 → «45.10»).
 */
export function formatAmount(importe: number): string {
    return formatCents(toCents(importe));
}

/**
 * Suma una llista d'imports en cèntims enters (el CtrlSum de la remesa).
 */
export function sumCents(importes: number[]): number {
    return importes.reduce((total, importe) => total + toCents(importe), 0);
}
